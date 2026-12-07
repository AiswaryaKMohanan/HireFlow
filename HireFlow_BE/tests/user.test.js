import { jest } from '@jest/globals';
import request from 'supertest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import prisma from '../src/config/prisma.js';
import { config } from '../src/config/env.js';

const BASE_URL = '/api/users';
const NON_EXISTENT_ID = 999999999;
const USER_FIELDS = ['active', 'createdAt', 'email', 'id', 'name', 'role'];

describe('User API', () => {
  const suffix = Date.now();
  const uniqueEmail = (label) => `user-${label}.${suffix}@test.com`;
  const createdUserIds = [];

  const ADMIN_PASSWORD = 'AdminPass@123';
  const RECRUITER_PASSWORD = 'RecruiterPass@123';

  let admin;
  let recruiter;
  let adminToken;
  let recruiterToken;

  const createUser = async ({ label, role = 'recruiter', active = true, password = 'Password@123' }) => {
    const user = await prisma.user.create({
      data: {
        name: `Test ${label}`,
        email: uniqueEmail(label),
        passwordHash: await bcrypt.hash(password, 10),
        role,
        active,
      },
    });
    createdUserIds.push(user.id);
    return user;
  };

  const login = async (email, password) => {
    const response = await request(app).post('/api/auth/login').send({ email, password });
    return response;
  };

  const as = (authToken) => ({
    list: () => request(app).get(BASE_URL).set('Authorization', `Bearer ${authToken}`),
    get: (id) => request(app).get(`${BASE_URL}/${id}`).set('Authorization', `Bearer ${authToken}`),
    update: (id, body) =>
      request(app).put(`${BASE_URL}/${id}`).set('Authorization', `Bearer ${authToken}`).send(body),
    deactivate: (id) =>
      request(app).patch(`${BASE_URL}/${id}/deactivate`).set('Authorization', `Bearer ${authToken}`),
    activate: (id) =>
      request(app).patch(`${BASE_URL}/${id}/activate`).set('Authorization', `Bearer ${authToken}`),
  });

  let adminApi;
  let recruiterApi;

  beforeAll(async () => {
    admin = await createUser({ label: 'admin', role: 'admin', password: ADMIN_PASSWORD });
    recruiter = await createUser({ label: 'recruiter', password: RECRUITER_PASSWORD });

    const adminLogin = await login(admin.email, ADMIN_PASSWORD);
    const recruiterLogin = await login(recruiter.email, RECRUITER_PASSWORD);
    expect(adminLogin.status).toBe(200);
    expect(recruiterLogin.status).toBe(200);

    adminToken = adminLogin.body.data.token;
    recruiterToken = recruiterLogin.body.data.token;
    adminApi = as(adminToken);
    recruiterApi = as(recruiterToken);
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    await prisma.$disconnect();
  });

  // ===========================================================================
  // 1. Get All Users — GET /api/users
  // ===========================================================================
  describe('GET /api/users', () => {
    test('1. admin fetches all users → 200', async () => {
      const response = await adminApi.list();

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);

      const ids = response.body.data.map((u) => u.id);
      expect(ids).toEqual(expect.arrayContaining([admin.id, recruiter.id]));
    });

    test('2. returns an empty array when no users exist → 200', async () => {
      const spy = jest.spyOn(prisma.user, 'findMany').mockResolvedValueOnce([]);

      try {
        const response = await adminApi.list();

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.count).toBe(0);
        expect(response.body.data).toEqual([]);
      } finally {
        spy.mockRestore();
      }
    });

    test('3. count matches the number of users → 200', async () => {
      const response = await adminApi.list();
      const dbCount = await prisma.user.count();

      expect(response.status).toBe(200);
      expect(response.body.count).toBe(response.body.data.length);
      expect(response.body.count).toBe(dbCount);
    });

    test('4. response structure is correct → 200', async () => {
      const response = await adminApi.list();

      expect(response.status).toBe(200);
      expect(Object.keys(response.body).sort()).toEqual(['count', 'data', 'success']);
      response.body.data.forEach((user) => {
        expect(Object.keys(user).sort()).toEqual(USER_FIELDS);
        expect(typeof user.id).toBe('number');
        expect(typeof user.name).toBe('string');
        expect(typeof user.email).toBe('string');
        expect(typeof user.active).toBe('boolean');
        expect(['admin', 'recruiter']).toContain(user.role);
        expect(Number.isNaN(Date.parse(user.createdAt))).toBe(false);
      });
    });

    test('5. recruiter tries to fetch all users → 403', async () => {
      const response = await recruiterApi.list();

      expect(response.status).toBe(403);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('You are not authorized to access this resource');
    });

    test('6. request without token → 401', async () => {
      const response = await request(app).get(BASE_URL);

      expect(response.status).toBe(401);
      expect(response.body.message).toBe('Access token is required');
    });

    test('7. request with invalid token → 401', async () => {
      const response = await as('invalid.token.value').list();

      expect(response.status).toBe(401);
      expect(response.body.message).toBe('Invalid or expired token');
    });
  });

  // ===========================================================================
  // 2. Get User by ID — GET /api/users/:id
  // ===========================================================================
  describe('GET /api/users/:id', () => {
    test('1. admin fetches existing user → 200', async () => {
      const response = await adminApi.get(recruiter.id);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toEqual({
        id: recruiter.id,
        name: recruiter.name,
        email: recruiter.email,
        role: 'recruiter',
        active: true,
        createdAt: recruiter.createdAt.toISOString(),
      });
    });

    test('2. fetch nonexistent user → 404', async () => {
      const response = await adminApi.get(NON_EXISTENT_ID);

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('User not found');
    });

    test('3. fetch using invalid ID (abc) → 400', async () => {
      const response = await adminApi.get('abc');

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('Invalid user ID');
    });

    test.each(['0', '-1', '1.5'])('4. fetch using zero/negative/decimal ID "%s" → 400', async (id) => {
      const response = await adminApi.get(id);

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('Invalid user ID');
    });

    test('5. recruiter tries to fetch user → 403', async () => {
      const response = await recruiterApi.get(admin.id);

      expect(response.status).toBe(403);
    });

    test('6. request without authentication → 401', async () => {
      const response = await request(app).get(`${BASE_URL}/${recruiter.id}`);

      expect(response.status).toBe(401);
    });
  });

  // ===========================================================================
  // 3. Update User — PUT /api/users/:id
  // ===========================================================================
  describe('PUT /api/users/:id', () => {
    let target;
    let other;

    beforeAll(async () => {
      target = await createUser({ label: 'update-target' });
      other = await createUser({ label: 'update-other' });
    });

    test('1. admin updates user name → 200', async () => {
      const response = await adminApi.update(target.id, { name: '  Renamed User  ' });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('User updated successfully');
      expect(response.body.data.name).toBe('Renamed User');
      expect(response.body.data.email).toBe(target.email); // unchanged
    });

    test('2. admin updates user email → 200', async () => {
      const newEmail = uniqueEmail('updated-email');
      const response = await adminApi.update(target.id, { email: newEmail });

      expect(response.status).toBe(200);
      expect(response.body.data.email).toBe(newEmail);

      const saved = await prisma.user.findUnique({ where: { id: target.id } });
      expect(saved.email).toBe(newEmail);
    });

    test('3. admin updates user role → 200', async () => {
      const response = await adminApi.update(target.id, { role: 'admin' });

      expect(response.status).toBe(200);
      expect(response.body.data.role).toBe('admin');

      // revert
      await adminApi.update(target.id, { role: 'recruiter' });
    });

    test('4. admin updates active status → 200', async () => {
      const response = await adminApi.update(target.id, { active: false });

      expect(response.status).toBe(200);
      expect(response.body.data.active).toBe(false);

      const reactivated = await adminApi.update(target.id, { active: true });
      expect(reactivated.body.data.active).toBe(true);
    });

    test('5. admin updates multiple fields → 200', async () => {
      const response = await adminApi.update(target.id, {
        name: 'Multi Update',
        email: uniqueEmail('multi'),
        role: 'recruiter',
        active: true,
      });

      expect(response.status).toBe(200);
      expect(response.body.data).toMatchObject({
        id: target.id,
        name: 'Multi Update',
        email: uniqueEmail('multi'),
        role: 'recruiter',
        active: true,
      });
    });

    test('6. update nonexistent user → 404', async () => {
      const response = await adminApi.update(NON_EXISTENT_ID, { name: 'Ghost' });

      expect(response.status).toBe(404);
      expect(response.body.message).toBe('User not found');
    });

    test.each(['abc', '0', '-1'])('7. update using invalid ID "%s" → 400', async (id) => {
      const response = await adminApi.update(id, { name: 'Whatever' });

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('Invalid user ID');
    });

    test('8. update with duplicate email → 409', async () => {
      const response = await adminApi.update(target.id, { email: other.email });

      expect(response.status).toBe(409);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Email already exists');

      const saved = await prisma.user.findUnique({ where: { id: target.id } });
      expect(saved.email).not.toBe(other.email);
    });

    test.each(['not-an-email', 'missing@tld', '@no-local.com', 'spaces in@test.com', '', 123])(
      '9. update with invalid email %p → 400',
      async (email) => {
        const response = await adminApi.update(target.id, { email });

        expect(response.status).toBe(400);
        expect(response.body.message).toBe('Invalid email address');
      }
    );

    test.each(['superuser', 'ADMIN', '', null, 1])('10. update with invalid role %p → 400', async (role) => {
      const response = await adminApi.update(target.id, { role });

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('Invalid role');
    });

    test('11. submit empty request body → 400', async () => {
      const response = await adminApi.update(target.id, {});

      expect(response.status).toBe(400);
      expect(response.body.message).toBe(
        'At least one of name, email, role or active must be provided'
      );
    });

    test('11b. submit no body at all → 400', async () => {
      const response = await request(app)
        .put(`${BASE_URL}/${target.id}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(response.status).toBe(400);
    });

    test.each([
      ['name is empty', { name: '' }, 'Name must be a non-empty string'],
      ['name is not a string', { name: 42 }, 'Name must be a non-empty string'],
      ['active is a string', { active: 'false' }, 'Active must be a boolean'],
    ])('11c. %s → 400', async (_label, body, message) => {
      const response = await adminApi.update(target.id, body);

      expect(response.status).toBe(400);
      expect(response.body.message).toBe(message);
    });

    test('12. recruiter tries to update user → 403', async () => {
      const response = await recruiterApi.update(target.id, { name: 'Hacked' });

      expect(response.status).toBe(403);

      const saved = await prisma.user.findUnique({ where: { id: target.id } });
      expect(saved.name).not.toBe('Hacked');
    });

    test('13. request without token → 401', async () => {
      const response = await request(app).put(`${BASE_URL}/${target.id}`).send({ name: 'Anon' });

      expect(response.status).toBe(401);
    });
  });

  // ===========================================================================
  // 4. Deactivate User — PATCH /api/users/:id/deactivate
  // ===========================================================================
  describe('PATCH /api/users/:id/deactivate', () => {
    let target;

    beforeAll(async () => {
      target = await createUser({ label: 'deactivate-target' });
    });

    test('1. admin deactivates active user → 200', async () => {
      const response = await adminApi.deactivate(target.id);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('User deactivated successfully');
      expect(response.body.data).toMatchObject({ id: target.id, active: false });

      const saved = await prisma.user.findUnique({ where: { id: target.id } });
      expect(saved.active).toBe(false);
    });

    test('2. deactivate nonexistent user → 404', async () => {
      const response = await adminApi.deactivate(NON_EXISTENT_ID);

      expect(response.status).toBe(404);
      expect(response.body.message).toBe('User not found');
    });

    test.each(['abc', '0', '-5'])('3. deactivate using invalid ID "%s" → 400', async (id) => {
      const response = await adminApi.deactivate(id);

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('Invalid user ID');
    });

    test('4. deactivate an already inactive user → 409', async () => {
      const response = await adminApi.deactivate(target.id);

      expect(response.status).toBe(409);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('User is already inactive');
    });

    test('5. recruiter tries to deactivate user → 403', async () => {
      const response = await recruiterApi.deactivate(admin.id);

      expect(response.status).toBe(403);

      const saved = await prisma.user.findUnique({ where: { id: admin.id } });
      expect(saved.active).toBe(true);
    });

    test('6. request without token → 401', async () => {
      const response = await request(app).patch(`${BASE_URL}/${target.id}/deactivate`);

      expect(response.status).toBe(401);
    });
  });

  // ===========================================================================
  // 5. Activate User — PATCH /api/users/:id/activate
  // ===========================================================================
  describe('PATCH /api/users/:id/activate', () => {
    let target;

    beforeAll(async () => {
      target = await createUser({ label: 'activate-target', active: false });
    });

    test('1. admin activates inactive user → 200', async () => {
      const response = await adminApi.activate(target.id);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('User activated successfully');
      expect(response.body.data).toMatchObject({ id: target.id, active: true });

      const saved = await prisma.user.findUnique({ where: { id: target.id } });
      expect(saved.active).toBe(true);
    });

    test('2. activate nonexistent user → 404', async () => {
      const response = await adminApi.activate(NON_EXISTENT_ID);

      expect(response.status).toBe(404);
      expect(response.body.message).toBe('User not found');
    });

    test.each(['abc', '0', '-5'])('3. activate using invalid ID "%s" → 400', async (id) => {
      const response = await adminApi.activate(id);

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('Invalid user ID');
    });

    test('4. activate an already active user → 409', async () => {
      const response = await adminApi.activate(target.id);

      expect(response.status).toBe(409);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('User is already active');
    });

    test('5. recruiter tries to activate user → 403', async () => {
      const response = await recruiterApi.activate(target.id);

      expect(response.status).toBe(403);
    });

    test('6. request without token → 401', async () => {
      const response = await request(app).patch(`${BASE_URL}/${target.id}/activate`);

      expect(response.status).toBe(401);
    });
  });

  // ===========================================================================
  // Security tests
  // ===========================================================================
  describe('Security', () => {
    test('1. recruiter cannot access any admin user-management endpoint', async () => {
      const responses = await Promise.all([
        recruiterApi.list(),
        recruiterApi.get(admin.id),
        recruiterApi.update(recruiter.id, { role: 'admin' }), // self-promotion attempt
        recruiterApi.deactivate(admin.id),
        recruiterApi.activate(admin.id),
      ]);

      responses.forEach((response) => expect(response.status).toBe(403));

      const saved = await prisma.user.findUnique({ where: { id: recruiter.id } });
      expect(saved.role).toBe('recruiter');
    });

    test('1b. a token with a forged role signed with the wrong secret is rejected', async () => {
      const forged = jwt.sign({ userId: recruiter.id, role: 'admin' }, 'wrong-secret');
      const response = await as(forged).list();

      expect(response.status).toBe(401);
    });

    test('2. a deactivated user cannot log in', async () => {
      const password = 'Deactivated@123';
      const user = await createUser({ label: 'cannot-login', password });

      expect((await login(user.email, password)).status).toBe(200);

      expect((await adminApi.deactivate(user.id)).status).toBe(200);

      const response = await login(user.email, password);
      expect(response.status).toBe(403);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Your account is inactive');
      expect(response.body.data?.token).toBeUndefined();

      // and can log in again once reactivated
      await adminApi.activate(user.id);
      expect((await login(user.email, password)).status).toBe(200);
    });

    describe('3. an admin cannot deactivate the last active admin', () => {
      let otherActiveAdminIds = [];

      // Temporarily make the test admin the only active admin
      beforeAll(async () => {
        const others = await prisma.user.findMany({
          where: { role: 'admin', active: true, id: { not: admin.id } },
          select: { id: true },
        });
        otherActiveAdminIds = others.map((u) => u.id);
        await prisma.user.updateMany({
          where: { id: { in: otherActiveAdminIds } },
          data: { active: false },
        });
      });

      afterAll(async () => {
        await prisma.user.updateMany({
          where: { id: { in: otherActiveAdminIds } },
          data: { active: true },
        });
      });

      test('via PATCH /deactivate → 400', async () => {
        const response = await adminApi.deactivate(admin.id);

        expect(response.status).toBe(400);
        expect(response.body.message).toBe('Cannot remove or deactivate the last active admin');
      });

      test('via PUT { active: false } → 400', async () => {
        const response = await adminApi.update(admin.id, { active: false });

        expect(response.status).toBe(400);
        expect(response.body.message).toBe('Cannot remove or deactivate the last active admin');
      });

      test('admin is still active afterwards', async () => {
        const saved = await prisma.user.findUnique({ where: { id: admin.id } });
        expect(saved.active).toBe(true);
      });

      test('another admin CAN be deactivated when more than one is active', async () => {
        const secondAdmin = await createUser({ label: 'second-admin', role: 'admin' });

        const response = await adminApi.deactivate(secondAdmin.id);

        expect(response.status).toBe(200);
      });
    });

    test('4. an admin cannot remove their own admin privileges', async () => {
      const response = await adminApi.update(admin.id, { role: 'recruiter' });

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('You cannot remove your own admin privileges');

      const saved = await prisma.user.findUnique({ where: { id: admin.id } });
      expect(saved.role).toBe('admin');
    });

    test('4b. an admin can demote a different admin', async () => {
      const otherAdmin = await createUser({ label: 'demote-me', role: 'admin' });

      const response = await adminApi.update(otherAdmin.id, { role: 'recruiter' });

      expect(response.status).toBe(200);
      expect(response.body.data.role).toBe('recruiter');
    });

    test('5. user passwords never appear in API responses', async () => {
      const responses = await Promise.all([
        adminApi.list(),
        adminApi.get(recruiter.id),
        adminApi.update(recruiter.id, { name: 'Secret Field Check' }),
        login(recruiter.email, RECRUITER_PASSWORD),
      ]);

      const target = await createUser({ label: 'pw-toggle' });
      responses.push(await adminApi.deactivate(target.id));
      responses.push(await adminApi.activate(target.id));

      const storedHash = (await prisma.user.findUnique({ where: { id: recruiter.id } })).passwordHash;

      responses.forEach((response) => {
        expect(response.status).toBeLessThan(300);
        const raw = JSON.stringify(response.body);
        expect(raw).not.toMatch(/"password(hash)?"\s*:/i); // no password / passwordHash keys
        expect(raw).not.toContain(storedHash);
        expect(raw).not.toContain(RECRUITER_PASSWORD);
      });
    });

    test('5b. passwordHash cannot be set through the update endpoint', async () => {
      const before = await prisma.user.findUnique({ where: { id: recruiter.id } });

      await adminApi.update(recruiter.id, { name: 'No PW Change', passwordHash: 'plain', password: 'x' });

      const after = await prisma.user.findUnique({ where: { id: recruiter.id } });
      expect(after.passwordHash).toBe(before.passwordHash);
    });

    test('6. passwords are hashed in the database', async () => {
      const password = 'PlainText@123';
      const email = uniqueEmail('hash-check');

      const response = await request(app)
        .post('/api/auth/register')
        .send({ name: 'Hash Check', email, password });

      expect(response.status).toBe(201);
      createdUserIds.push(response.body.data.id);
      expect(JSON.stringify(response.body)).not.toMatch(/"password(hash)?"\s*:/i);

      const saved = await prisma.user.findUnique({ where: { email } });
      expect(saved.passwordHash).not.toBe(password);
      expect(saved.passwordHash).not.toContain(password);
      expect(saved.passwordHash).toMatch(/^\$2[aby]\$\d{2}\$/); // bcrypt format
      expect(await bcrypt.compare(password, saved.passwordHash)).toBe(true);
    });

    test('7. invalid roles are rejected and not saved', async () => {
      const target = await createUser({ label: 'role-check' });

      for (const role of ['superadmin', 'root', 'Admin', ' admin ', '']) {
        const response = await adminApi.update(target.id, { role });
        expect(response.status).toBe(400);
        expect(response.body.message).toBe('Invalid role');
      }

      const saved = await prisma.user.findUnique({ where: { id: target.id } });
      expect(saved.role).toBe('recruiter');
    });
  });
});
