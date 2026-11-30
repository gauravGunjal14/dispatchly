const { verifyAccessToken } = require('../config/jwt');
const User = require('../models/User');
const Booking = require('../models/Booking');
const TechnicianProfile = require('../models/TechnicianProfile');
const { processLocationUpdate } = require('./tracking/locationService');

const JOIN_RATE_LIMIT_MAX = 20;
const JOIN_RATE_LIMIT_WINDOW_MS = 10 * 1000;

/**
 * Logs a denied socket attempt with only user id and event name (never tokens).
 */
function logDenied(userId, eventName, reason = '') {
  const suffix = reason ? ` reason=${reason}` : '';
  console.warn(`[Socket Denied] user=${userId || 'anonymous'} event=${eventName}${suffix}`);
}

/**
 * Checks per-socket sliding-window rate limit for room join events.
 */
function allowJoinEvent(socket, eventName) {
  const now = Date.now();
  if (!Array.isArray(socket._joinTimestamps)) {
    socket._joinTimestamps = [];
  }
  socket._joinTimestamps = socket._joinTimestamps.filter((ts) => now - ts < JOIN_RATE_LIMIT_WINDOW_MS);
  if (socket._joinTimestamps.length >= JOIN_RATE_LIMIT_MAX) {
    logDenied(socket.user?.id, eventName, 'rate_limited');
    return false;
  }
  socket._joinTimestamps.push(now);
  return true;
}

/**
 * Socket.IO handshake authentication middleware.
 * Reads access token only from socket.handshake.auth.token or Authorization: Bearer header.
 * Query-string tokens (socket.handshake.query.token) are intentionally ignored/rejected.
 */
async function socketAuthMiddleware(socket, next) {
  try {
    const authHeader = socket.handshake.headers?.authorization;
    const bearerToken =
      typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : null;

    const token = socket.handshake.auth?.token || bearerToken;

    if (!token || typeof token !== 'string') {
      return next(new Error('unauthorized'));
    }

    let decoded;
    try {
      decoded = verifyAccessToken(token);
    } catch {
      return next(new Error('unauthorized'));
    }

    const user = await User.findById(decoded.userId);
    if (!user || !user.isActive) {
      return next(new Error('unauthorized'));
    }

    if (decoded.tokenVersion !== undefined && user.tokenVersion !== decoded.tokenVersion) {
      return next(new Error('unauthorized'));
    }

    socket.user = {
      id: user._id.toString(),
      role: user.role,
    };
    socket.tokenExp = decoded.exp || null;

    return next();
  } catch {
    return next(new Error('unauthorized'));
  }
}

/**
 * Registers authenticated room-join and telemetry handlers on a connected socket.
 *
 * Expired token handling on long-lived sockets:
 * - Initial and reconnect handshakes are rejected by socketAuthMiddleware when the token is expired.
 * - While connected, socket.use checks decoded.exp before processing incoming events; if the access
 *   token has expired, the server emits 'auth:expired' and disconnects the socket so the client
 *   reconnects with a freshly refreshed access token.
 */
function registerSocketHandlers(io, socket) {
  // Auto-join the authenticated user's private room
  socket.join(`user:${socket.user.id}`);

  // Guard long-lived sockets against expired access tokens on incoming events
  socket.use((packet, next) => {
    if (socket.tokenExp && Date.now() >= socket.tokenExp * 1000) {
      logDenied(socket.user?.id, packet?.[0] || 'event', 'token_expired');
      socket.emit('auth:expired', { message: 'Access token expired; please reconnect with a fresh token.' });
      socket.disconnect(true);
      return;
    }
    next();
  });

  // Compatibility handler: only allows joining own user room
  socket.on('join:user', (userId) => {
    if (!allowJoinEvent(socket, 'join:user')) return;
    if (!userId || String(userId) !== socket.user.id) {
      logDenied(socket.user.id, 'join:user', 'forbidden_user_room');
      socket.emit('user:join_denied', { userId, reason: 'Access denied' });
      return;
    }
    socket.join(`user:${socket.user.id}`);
  });

  // Ticket room: allowed only for the booking's customer, assigned technician's user, or admin
  socket.on('join:ticket', async (ticketId) => {
    if (!allowJoinEvent(socket, 'join:ticket')) return;
    if (!ticketId) return;

    try {
      const booking = await Booking.findById(ticketId).populate('assignedTechnician');
      if (!booking) {
        logDenied(socket.user.id, 'join:ticket', 'booking_not_found');
        return socket.emit('ticket:join_denied', { ticketId, reason: 'Booking not found' });
      }

      const isAdmin = socket.user.role === 'admin';
      const isCustomer = booking.customer?.toString() === socket.user.id;
      const isAssignedTech = Boolean(
        booking.assignedTechnician &&
          booking.assignedTechnician.user?.toString() === socket.user.id
      );

      if (isAdmin || isCustomer || isAssignedTech) {
        socket.join(`ticket:${ticketId}`);
        return socket.emit('ticket:joined', { ticketId });
      }

      logDenied(socket.user.id, 'join:ticket', 'not_party_to_booking');
      return socket.emit('ticket:join_denied', {
        ticketId,
        reason: 'Access denied: not party to this booking',
      });
    } catch {
      logDenied(socket.user.id, 'join:ticket', 'lookup_error');
      return socket.emit('ticket:join_denied', { ticketId, reason: 'Error verifying room access' });
    }
  });

  // Admin dispatch room: admins only
  socket.on('join:admin', () => {
    if (!allowJoinEvent(socket, 'join:admin')) return;
    if (socket.user.role !== 'admin') {
      logDenied(socket.user.id, 'join:admin', 'admin_only');
      socket.emit('admin:join_denied', { reason: 'Access denied: admin role required' });
      return;
    }
    socket.join('admin:dispatch');
  });

  // Technician live location stream: technician role only; locationService broadcasts to ticket room only if an active booking exists
  socket.on('technician:location', async (payload) => {
    if (socket.user.role !== 'technician') {
      logDenied(socket.user.id, 'technician:location', 'technician_only');
      return;
    }
    if (!payload || !Array.isArray(payload.coordinates)) return;

    try {
      const techProfile = await TechnicianProfile.findOne({ user: socket.user.id });
      if (!techProfile) return;

      await processLocationUpdate({
        technicianProfileId: techProfile._id,
        coordinates: payload.coordinates,
        heading: payload.heading,
        speed: payload.speed,
        timestamp: payload.timestamp,
      });
    } catch (err) {
      console.error('[Socket Location Error]', err.message || err);
    }
  });
}

module.exports = {
  socketAuthMiddleware,
  registerSocketHandlers,
  JOIN_RATE_LIMIT_MAX,
  JOIN_RATE_LIMIT_WINDOW_MS,
};
