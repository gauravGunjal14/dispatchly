process.env.NODE_ENV = 'test';
process.env.JWT_ACCESS_SECRET = process.env.JWT_ACCESS_SECRET || 'test_access_secret_socket_auth';
process.env.JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || 'test_refresh_secret_socket_auth';

const http = require('http');
const { Server } = require('socket.io');
const { io: Client } = require('socket.io-client');
const mongoose = require('mongoose');
const { generateTokens } = require('../src/config/jwt');
const User = require('../src/models/User');
const Booking = require('../src/models/Booking');
const TechnicianProfile = require('../src/models/TechnicianProfile');
const { socketAuthMiddleware, registerSocketHandlers } = require('../src/services/socketAuth');
const locationService = require('../src/services/tracking/locationService');

describe('Socket.IO Authentication & Room Authorization', () => {
  let httpServer;
  let ioServer;
  let port;

  const customerUser = {
    _id: new mongoose.Types.ObjectId(),
    role: 'customer',
    isActive: true,
    tokenVersion: 1,
  };
  const otherCustomerUser = {
    _id: new mongoose.Types.ObjectId(),
    role: 'customer',
    isActive: true,
    tokenVersion: 1,
  };
  const techUser = {
    _id: new mongoose.Types.ObjectId(),
    role: 'technician',
    isActive: true,
    tokenVersion: 1,
  };
  const adminUser = {
    _id: new mongoose.Types.ObjectId(),
    role: 'admin',
    isActive: true,
    tokenVersion: 1,
  };
  const inactiveUser = {
    _id: new mongoose.Types.ObjectId(),
    role: 'customer',
    isActive: false,
    tokenVersion: 1,
  };

  const techProfileId = new mongoose.Types.ObjectId();
  const bookingId = new mongoose.Types.ObjectId();

  const usersById = new Map([
    [customerUser._id.toString(), customerUser],
    [otherCustomerUser._id.toString(), otherCustomerUser],
    [techUser._id.toString(), techUser],
    [adminUser._id.toString(), adminUser],
    [inactiveUser._id.toString(), inactiveUser],
  ]);

  const makeToken = (u, versionOverride) =>
    generateTokens({
      _id: u._id,
      email: `${u.role}@test.local`,
      role: u.role,
      name: u.role,
      tokenVersion: versionOverride !== undefined ? versionOverride : u.tokenVersion,
    }).accessToken;

  const connectClient = (opts = {}) =>
    new Promise((resolve, reject) => {
      const client = Client(`http://127.0.0.1:${port}`, {
        transports: ['websocket'],
        reconnection: false,
        ...opts,
      });
      client.on('connect', () => resolve(client));
      client.on('connect_error', (err) => {
        client.close();
        reject(err);
      });
    });

  beforeAll(async () => {
    httpServer = http.createServer();
    ioServer = new Server(httpServer);
    ioServer.use(socketAuthMiddleware);
    ioServer.on('connection', (socket) => registerSocketHandlers(ioServer, socket));

    await new Promise((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => {
        port = httpServer.address().port;
        resolve();
      });
    });
  });

  beforeEach(() => {
    jest.spyOn(User, 'findById').mockImplementation(async (id) => usersById.get(String(id)) || null);
    jest.spyOn(Booking, 'findById').mockImplementation((id) => ({
      populate: async () => {
        if (String(id) !== bookingId.toString()) return null;
        return {
          _id: bookingId,
          customer: customerUser._id,
          assignedTechnician: {
            _id: techProfileId,
            user: techUser._id,
          },
        };
      },
    }));
    jest.spyOn(TechnicianProfile, 'findOne').mockImplementation(async ({ user }) => {
      if (String(user) === techUser._id.toString()) {
        return { _id: techProfileId, user: techUser._id };
      }
      return null;
    });
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  afterAll(async () => {
    await new Promise((resolve) => ioServer.close(() => resolve()));
    if (httpServer.listening) {
      await new Promise((resolve) => httpServer.close(() => resolve()));
    }
  });

  it('rejects unauthenticated connection with unauthorized', async () => {
    await expect(connectClient()).rejects.toThrow('unauthorized');
  });

  it('rejects query-string token when auth.token and Authorization header are absent', async () => {
    const token = makeToken(customerUser);
    await expect(connectClient({ query: { token } })).rejects.toThrow('unauthorized');
  });

  it('rejects deactivated user and stale tokenVersion', async () => {
    await expect(connectClient({ auth: { token: makeToken(inactiveUser) } })).rejects.toThrow('unauthorized');
    await expect(connectClient({ auth: { token: makeToken(customerUser, 999) } })).rejects.toThrow('unauthorized');
  });

  it('connects with valid token and auto-joins own user room', async () => {
    const client = await connectClient({ auth: { token: makeToken(customerUser) } });
    try {
      const socketsInRoom = await ioServer.in(`user:${customerUser._id}`).fetchSockets();
      expect(socketsInRoom.length).toBe(1);
      expect(socketsInRoom[0].user).toEqual({
        id: customerUser._id.toString(),
        role: 'customer',
      });
    } finally {
      client.close();
    }
  });

  it('denies joining another user room via join:user', async () => {
    const client = await connectClient({ auth: { token: makeToken(customerUser) } });
    try {
      const denied = new Promise((resolve) => client.once('user:join_denied', resolve));
      client.emit('join:user', otherCustomerUser._id.toString());
      const payload = await denied;
      expect(payload.userId).toBe(otherCustomerUser._id.toString());

      const otherRoomSockets = await ioServer.in(`user:${otherCustomerUser._id}`).fetchSockets();
      expect(otherRoomSockets.length).toBe(0);
    } finally {
      client.close();
    }
  });

  it('denies ticket room for unrelated customer and allows booking customer, assigned technician, and admin', async () => {
    const unrelated = await connectClient({ auth: { token: makeToken(otherCustomerUser) } });
    try {
      const denied = new Promise((resolve) => unrelated.once('ticket:join_denied', resolve));
      unrelated.emit('join:ticket', bookingId.toString());
      const res = await denied;
      expect(res.ticketId).toBe(bookingId.toString());
    } finally {
      unrelated.close();
    }

    for (const allowedUser of [customerUser, techUser, adminUser]) {
      const client = await connectClient({ auth: { token: makeToken(allowedUser) } });
      try {
        const joined = new Promise((resolve) => client.once('ticket:joined', resolve));
        client.emit('join:ticket', bookingId.toString());
        const res = await joined;
        expect(res.ticketId).toBe(bookingId.toString());
      } finally {
        client.close();
      }
    }
  });

  it('denies join:admin for non-admins and allows admin', async () => {
    const cust = await connectClient({ auth: { token: makeToken(customerUser) } });
    try {
      const denied = new Promise((resolve) => cust.once('admin:join_denied', resolve));
      cust.emit('join:admin');
      await denied;
      const adminRoom = await ioServer.in('admin:dispatch').fetchSockets();
      expect(adminRoom.length).toBe(0);
    } finally {
      cust.close();
    }

    const admin = await connectClient({ auth: { token: makeToken(adminUser) } });
    try {
      admin.emit('join:admin');
      await new Promise((r) => setTimeout(r, 80));
      const adminRoom = await ioServer.in('admin:dispatch').fetchSockets();
      expect(adminRoom.length).toBe(1);
    } finally {
      admin.close();
    }
  });

  it('rejects technician:location from a customer', async () => {
    const locSpy = jest.spyOn(locationService, 'processLocationUpdate').mockResolvedValue({ success: true });
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});

    const cust = await connectClient({ auth: { token: makeToken(customerUser) } });
    try {
      cust.emit('technician:location', { coordinates: [72.8777, 19.076] });
      await new Promise((r) => setTimeout(r, 80));
      expect(locSpy).not.toHaveBeenCalled();
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('event=technician:location'));
    } finally {
      cust.close();
    }
  });
});
