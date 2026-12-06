import request from 'supertest';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import prisma from '../src/config/prisma.js';
import { config } from '../src/config/env.js';

const BASE_URL = '/api/jobs';
const NON_EXISTENT_ID = 999999999;

const JOB_FIELDS = [
  'id',
  'title',
  'description',
  'department',
  'location',
  'employmentType',
  'salaryMin',
  'salaryMax',
  'status',
  'recruiterId',
  'createdAt',
  'updatedAt',
];

describe('Job API', () => {
  const suffix = Date.now();
  const recruiterCredentials = {
    email: `job-recruiter.${suffix}@test.com`,
    password: 'TestPassword@123',
  };

  let token;
  let recruiterId;
  let adminUser; // a user whose role is not "recruiter"
  let jobId; // main job used across tests

  const api = {
    list: () => request(app).get(BASE_URL).set('Authorization', `Bearer ${token}`),
    get: (id) => request(app).get(`${BASE_URL}/${id}`).set('Authorization', `Bearer ${token}`),
    create: (body) => request(app).post(BASE_URL).set('Authorization', `Bearer ${token}`).send(body),
    update: (id, body) =>
      request(app).put(`${BASE_URL}/${id}`).set('Authorization', `Bearer ${token}`).send(body),
    remove: (id) => request(app).delete(`${BASE_URL}/${id}`).set('Authorization', `Bearer ${token}`),
  };

  const validJob = (overrides = {}) => ({
    title: 'Frontend Developer Test',
    description: 'Test job description',
    department: 'Engineering',
    location: 'Dubai',
    employmentType: 'Full-time',
    recruiterId,
    ...overrides,
  });

  // Create a dedicated recruiter and log in through the real auth endpoint
  beforeAll(async () => {
    const recruiter = await prisma.user.create({
      data: {
        name: 'Job Test Recruiter',
        email: recruiterCredentials.email,
        passwordHash: await bcrypt.hash(recruiterCredentials.password, 10),
        role: 'recruiter',
      },
    });

    adminUser = await prisma.user.create({
      data: {
        name: 'Job Test Admin',
        email: `job-admin.${suffix}@test.com`,
        passwordHash: 'not-used',
        role: 'admin',
      },
    });

    const loginResponse = await request(app).post('/api/auth/login').send(recruiterCredentials);

    expect(loginResponse.status).toBe(200);
    token = loginResponse.body.data.token;
    recruiterId = loginResponse.body.data.recruiter.id;

    expect(token).toBeDefined();
    expect(recruiterId).toBe(recruiter.id);
  });

  // Create a job before running the tests
  beforeAll(async () => {
    const response = await api.create(validJob());

    expect(response.status).toBe(201);
    jobId = response.body.data.id;
  });

  afterAll(async () => {
    const userIds = [recruiterId, adminUser?.id].filter(Boolean);
    await prisma.job.deleteMany({ where: { recruiterId: { in: userIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.$disconnect();
  });

  // ---------------------------------------------------------------------------
  describe('POST /api/jobs', () => {
    test('should create a job successfully', async () => {
      const response = await api.create(
        validJob({ title: 'Backend Developer Test', description: 'Backend API testing role', department: 'IT' })
      );

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Job created successfully');
      expect(response.body.data).toMatchObject({
        title: 'Backend Developer Test',
        description: 'Backend API testing role',
        department: 'IT',
        location: 'Dubai',
        employmentType: 'Full-time',
        status: 'open',
        recruiterId,
        salaryMin: null,
        salaryMax: null,
      });
    });

    test('should create a job with only required fields', async () => {
      const response = await api.create({ title: 'Minimal', description: 'Minimal job', recruiterId });

      expect(response.status).toBe(201);
      expect(response.body.data).toMatchObject({
        department: null,
        location: null,
        employmentType: null,
      });
    });

    test('should trim title and description', async () => {
      const response = await api.create(validJob({ title: '  Trimmed  ', description: '  Desc  ' }));

      expect(response.status).toBe(201);
      expect(response.body.data.title).toBe('Trimmed');
      expect(response.body.data.description).toBe('Desc');
    });

    test('should store salary range (numbers and numeric strings)', async () => {
      const response = await api.create(validJob({ salaryMin: 5000, salaryMax: '8000.50' }));

      expect(response.status).toBe(201);
      expect(Number(response.body.data.salaryMin)).toBe(5000);
      expect(Number(response.body.data.salaryMax)).toBe(8000.5);
    });

    test('should keep a salary of 0 instead of dropping it', async () => {
      const response = await api.create(validJob({ salaryMin: 0, salaryMax: 100 }));

      expect(response.status).toBe(201);
      expect(Number(response.body.data.salaryMin)).toBe(0);
    });

    test('should accept recruiterId as a numeric string', async () => {
      const response = await api.create(validJob({ recruiterId: String(recruiterId) }));

      expect(response.status).toBe(201);
      expect(response.body.data.recruiterId).toBe(recruiterId);
    });

    test.each([
      ['title is missing', { title: undefined }],
      ['description is missing', { description: undefined }],
      ['recruiterId is missing', { recruiterId: undefined }],
      ['title is empty', { title: '' }],
      ['title is whitespace', { title: '   ' }],
      ['title is not a string', { title: 123 }],
      ['description is whitespace', { description: '  ' }],
    ])('should return 400 when %s', async (_label, overrides) => {
      const response = await api.create(validJob(overrides));

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Title, description and recruiterId are required');
    });

    test('should return 400 when request body is empty', async () => {
      const response = await request(app).post(BASE_URL).set('Authorization', `Bearer ${token}`);

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('Title, description and recruiterId are required');
    });

    test.each(['abc', -1, 1.5])('should return 400 when recruiterId is %p', async (badId) => {
      const response = await api.create(validJob({ recruiterId: badId }));

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('recruiterId must be a positive integer');
    });

    test('should reject a non-existent recruiter', async () => {
      const response = await api.create(validJob({ recruiterId: NON_EXISTENT_ID }));

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('Valid recruiter not found');
    });

    test('should reject a user whose role is not recruiter', async () => {
      const response = await api.create(validJob({ recruiterId: adminUser.id }));

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('Valid recruiter not found');
    });

    test.each([
      ['salaryMin is text', { salaryMin: 'lots' }, 'salaryMin'],
      ['salaryMin is negative', { salaryMin: -100 }, 'salaryMin'],
      ['salaryMax is empty string', { salaryMax: '' }, 'salaryMax'],
      ['salaryMax is boolean', { salaryMax: true }, 'salaryMax'],
    ])('should return 400 when %s', async (_label, overrides, field) => {
      const response = await api.create(validJob(overrides));

      expect(response.status).toBe(400);
      expect(response.body.message).toBe(`${field} must be a valid non-negative number or null`);
    });

    test('should return 400 when salaryMin is greater than salaryMax', async () => {
      const response = await api.create(validJob({ salaryMin: 9000, salaryMax: 1000 }));

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('salaryMin cannot be greater than salaryMax');
    });
  });

  // ---------------------------------------------------------------------------
  describe('GET /api/jobs', () => {
    test('should fetch all jobs', async () => {
      const response = await api.list();

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
      expect(response.body.count).toBeGreaterThan(0);
      expect(response.body.count).toBe(response.body.data.length);
      expect(response.body.data.map((j) => j.id)).toContain(jobId);
    });

    test('should return jobs ordered by createdAt descending', async () => {
      const response = await api.list();

      const dates = response.body.data.map((j) => new Date(j.createdAt).getTime());
      expect(dates).toEqual([...dates].sort((a, b) => b - a));
    });
  });

  // ---------------------------------------------------------------------------
  describe('GET /api/jobs/:jobId', () => {
    test('should fetch job by ID', async () => {
      const response = await api.get(jobId);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data.id).toBe(jobId);
      expect(response.body.data.title).toBe('Frontend Developer Test');
    });

    test('should return 404 when job does not exist', async () => {
      const response = await api.get(NON_EXISTENT_ID);

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Job not found');
    });
  });

  // ---------------------------------------------------------------------------
  describe('PUT /api/jobs/:jobId', () => {
    test('should update a job successfully', async () => {
      const response = await api.update(jobId, {
        title: 'Updated Frontend Developer',
        location: 'Abu Dhabi',
      });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Job updated successfully');
      expect(response.body.data).toMatchObject({
        id: jobId,
        title: 'Updated Frontend Developer',
        location: 'Abu Dhabi',
        description: 'Test job description', // unchanged
      });

      const saved = await prisma.job.findUnique({ where: { id: jobId } });
      expect(saved.title).toBe('Updated Frontend Developer');
    });

    test('should update status', async () => {
      const response = await api.update(jobId, { status: 'closed' });

      expect(response.status).toBe(200);
      expect(response.body.data.status).toBe('closed');

      await api.update(jobId, { status: 'open' });
    });

    test('should update salaries and allow clearing them with null', async () => {
      let response = await api.update(jobId, { salaryMin: 1000, salaryMax: 2000 });
      expect(response.status).toBe(200);
      expect(Number(response.body.data.salaryMin)).toBe(1000);
      expect(Number(response.body.data.salaryMax)).toBe(2000);

      response = await api.update(jobId, { salaryMin: null, salaryMax: null });
      expect(response.status).toBe(200);
      expect(response.body.data.salaryMin).toBeNull();
      expect(response.body.data.salaryMax).toBeNull();
    });

    test('should return 400 when new salaryMin exceeds the existing salaryMax', async () => {
      await api.update(jobId, { salaryMin: 1000, salaryMax: 2000 });

      const response = await api.update(jobId, { salaryMin: 5000 });

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('salaryMin cannot be greater than salaryMax');

      await api.update(jobId, { salaryMin: null, salaryMax: null });
    });

    test('should reject invalid job ID during update', async () => {
      const response = await api.update('abc', { title: 'Updated Job' });

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('Invalid job ID');
    });

    test('should return 400 when no fields are provided', async () => {
      const response = await api.update(jobId, {});

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('At least one job field must be provided');
    });

    test('should return 400 when request body is missing', async () => {
      const response = await request(app)
        .put(`${BASE_URL}/${jobId}`)
        .set('Authorization', `Bearer ${token}`);

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('At least one job field must be provided');
    });

    test.each([
      ['title', ''],
      ['title', '   '],
      ['description', ''],
      ['status', 42],
    ])('should return 400 when %s is %p', async (field, value) => {
      const response = await api.update(jobId, { [field]: value });

      expect(response.status).toBe(400);
      expect(response.body.message).toBe(`${field} must be a non-empty string`);
    });

    test('should return 400 when salary is invalid', async () => {
      const response = await api.update(jobId, { salaryMax: 'abc' });

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('salaryMax must be a valid non-negative number or null');
    });

    test('should return 404 when job does not exist', async () => {
      const response = await api.update(NON_EXISTENT_ID, { title: 'Ghost' });

      expect(response.status).toBe(404);
      expect(response.body.message).toBe('Job not found');
    });
  });

  // ---------------------------------------------------------------------------
  describe('Invalid job IDs', () => {
    const INVALID_IDS = ['abc', '0', '-1', '1.5'];

    test.each(INVALID_IDS)('GET should return 400 for id "%s"', async (id) => {
      const response = await api.get(id);

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('Invalid job ID');
    });

    test.each(INVALID_IDS)('PUT should return 400 for id "%s"', async (id) => {
      const response = await api.update(id, { title: 'x' });

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('Invalid job ID');
    });

    test.each(INVALID_IDS)('DELETE should return 400 for id "%s"', async (id) => {
      const response = await api.remove(id);

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('Invalid job ID');
    });
  });

  // ---------------------------------------------------------------------------
  describe('Missing/invalid JWT', () => {
    const routes = [
      ['get', BASE_URL],
      ['post', BASE_URL],
      ['get', `${BASE_URL}/1`],
      ['put', `${BASE_URL}/1`],
      ['delete', `${BASE_URL}/1`],
    ];

    test.each(routes)('%s %s should return 401 without a token', async (method, url) => {
      const response = await request(app)[method](url);

      expect(response.status).toBe(401);
      expect(response.body.message).toBe('Access token is required');
    });

    test.each(routes)('%s %s should return 401 with an invalid token', async (method, url) => {
      const response = await request(app)[method](url).set('Authorization', 'Bearer invalid.token');

      expect(response.status).toBe(401);
      expect(response.body.message).toBe('Invalid or expired token');
    });

    test('should return 401 when token is expired', async () => {
      const expired = jwt.sign(
        { userId: recruiterId, role: 'recruiter', exp: Math.floor(Date.now() / 1000) - 60 },
        config.jwtSecret
      );
      const response = await request(app).get(BASE_URL).set('Authorization', `Bearer ${expired}`);

      expect(response.status).toBe(401);
    });
  });

  // ---------------------------------------------------------------------------
  describe('Response structure validation', () => {
    const expectJobShape = (job) => {
      expect(Object.keys(job).sort()).toEqual([...JOB_FIELDS].sort());
      expect(typeof job.id).toBe('number');
      expect(typeof job.title).toBe('string');
      expect(typeof job.status).toBe('string');
      expect(typeof job.recruiterId).toBe('number');
      expect(Number.isNaN(Date.parse(job.createdAt))).toBe(false);
      expect(Number.isNaN(Date.parse(job.updatedAt))).toBe(false);
    };

    test('list response has success, count and job objects', async () => {
      const response = await api.list();

      expect(Object.keys(response.body).sort()).toEqual(['count', 'data', 'success']);
      response.body.data.forEach(expectJobShape);
    });

    test('get-by-id response has success and a job object', async () => {
      const response = await api.get(jobId);

      expect(Object.keys(response.body).sort()).toEqual(['data', 'success']);
      expectJobShape(response.body.data);
    });

    test('create and update responses have success, message and a job object', async () => {
      const created = await api.create(validJob({ title: 'Shape Check' }));
      expect(Object.keys(created.body).sort()).toEqual(['data', 'message', 'success']);
      expectJobShape(created.body.data);

      const updated = await api.update(created.body.data.id, { location: 'Sharjah' });
      expect(Object.keys(updated.body).sort()).toEqual(['data', 'message', 'success']);
      expectJobShape(updated.body.data);
    });

    test('error responses have success: false and a message', async () => {
      const responses = await Promise.all([api.create({}), api.get('abc'), api.get(NON_EXISTENT_ID)]);

      responses.forEach((response) => {
        expect(response.body.success).toBe(false);
        expect(typeof response.body.message).toBe('string');
      });
    });
  });

  // ---------------------------------------------------------------------------
  describe('DELETE /api/jobs/:jobId', () => {
    test('should delete a job successfully', async () => {
      const response = await api.remove(jobId);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Job deleted successfully');
    });

    test('should return 404 for deleted job', async () => {
      const response = await api.get(jobId);

      expect(response.status).toBe(404);
    });

    test('should return 404 when deleting an already deleted job', async () => {
      const response = await api.remove(jobId);

      expect(response.status).toBe(404);
      expect(response.body.message).toBe('Job not found');
    });

    test('should cascade-delete applications for the deleted job', async () => {
      const job = (await api.create(validJob({ title: 'Cascade Job' }))).body.data;
      const candidate = await prisma.candidate.create({ data: { fullName: 'Cascade Candidate' } });
      const application = await prisma.application.create({
        data: { candidateId: candidate.id, jobId: job.id },
      });

      const response = await api.remove(job.id);
      expect(response.status).toBe(200);

      const found = await prisma.application.findUnique({ where: { id: application.id } });
      expect(found).toBeNull();

      await prisma.candidate.delete({ where: { id: candidate.id } });
    });
  });
});
