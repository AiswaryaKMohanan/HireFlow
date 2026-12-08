import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import prisma from '../src/config/prisma.js';
import { config } from '../src/config/env.js';

const BASE_URL = '/api/applications';
const NON_EXISTENT_ID = 999999999;

describe('Application API', () => {
  let token;
  let userId;
  let candidate;
  let secondCandidate;
  let thirdCandidate;
  let openJob;
  let closedJob;

  const auth = (req) => req.set('Authorization', `Bearer ${token}`);

  beforeAll(async () => {
    const loginResponse = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@hireflow.com', password: 'Admin@12345' });

    expect(loginResponse.status).toBe(200);
    token = loginResponse.body.data.token;
    userId = loginResponse.body.data.recruiter.id;

    // Test fixtures
    const suffix = Date.now();
    candidate = await prisma.candidate.create({
      data: { fullName: `Test Candidate ${suffix}`, email: `candidate${suffix}@test.com` },
    });
    secondCandidate = await prisma.candidate.create({
      data: { fullName: `Second Candidate ${suffix}`, email: `candidate2${suffix}@test.com` },
    });
    thirdCandidate = await prisma.candidate.create({
      data: { fullName: `Third Candidate ${suffix}`, email: `candidate3${suffix}@test.com` },
    });
    openJob = await prisma.job.create({
      data: {
        title: `Open Job ${suffix}`,
        description: 'Test open job',
        status: 'open',
        recruiterId: userId,
      },
    });
    closedJob = await prisma.job.create({
      data: {
        title: `Closed Job ${suffix}`,
        description: 'Test closed job',
        status: 'closed',
        recruiterId: userId,
      },
    });
  });

  afterAll(async () => {
    // Deleting jobs/candidates cascades to their applications
    await prisma.job.deleteMany({ where: { id: { in: [openJob?.id, closedJob?.id].filter(Boolean) } } });
    await prisma.candidate.deleteMany({
      where: {
        id: { in: [candidate?.id, secondCandidate?.id, thirdCandidate?.id].filter(Boolean) },
      },
    });
    await prisma.$disconnect();
  });

  // ---------------------------------------------------------------------------
  describe('Authentication', () => {
    test('should return 401 when no token is provided', async () => {
      const response = await request(app).get(BASE_URL);

      expect(response.status).toBe(401);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Access token is required');
    });

    test('should return 401 when token is invalid', async () => {
      const response = await request(app)
        .get(BASE_URL)
        .set('Authorization', 'Bearer invalid.token.value');

      expect(response.status).toBe(401);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Invalid or expired token');
    });

    test.each([
      ['post', BASE_URL],
      ['get', `${BASE_URL}/1`],
      ['put', `${BASE_URL}/1`],
      ['delete', `${BASE_URL}/1`],
    ])('should return 401 for %s %s without a token', async (method, url) => {
      const response = await request(app)[method](url);

      expect(response.status).toBe(401);
    });

    test('should return 401 when Authorization header has no Bearer scheme', async () => {
      const response = await request(app).get(BASE_URL).set('Authorization', token);

      expect(response.status).toBe(401);
      expect(response.body.message).toBe('Access token is required');
    });

    test('should return 401 when token is signed with a different secret', async () => {
      const forged = jwt.sign({ userId, role: 'admin' }, 'not-the-real-secret');
      const response = await request(app).get(BASE_URL).set('Authorization', `Bearer ${forged}`);

      expect(response.status).toBe(401);
      expect(response.body.message).toBe('Invalid or expired token');
    });

    test('should return 401 when token is expired', async () => {
      const expired = jwt.sign(
        { userId, role: 'admin', exp: Math.floor(Date.now() / 1000) - 60 },
        config.jwtSecret
      );
      const response = await request(app).get(BASE_URL).set('Authorization', `Bearer ${expired}`);

      expect(response.status).toBe(401);
      expect(response.body.message).toBe('Invalid or expired token');
    });
  });

  // ---------------------------------------------------------------------------
  // Application routes currently require authentication only — any role is allowed.
  describe('Role-based authorization', () => {
    test.each(['admin', 'recruiter'])('should allow a %s to list applications', async (role) => {
      const roleToken = jwt.sign({ userId, role }, config.jwtSecret, { expiresIn: '1h' });
      const response = await request(app).get(BASE_URL).set('Authorization', `Bearer ${roleToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });

    test('should allow a recruiter to fetch a single application endpoint', async () => {
      const roleToken = jwt.sign({ userId, role: 'recruiter' }, config.jwtSecret, { expiresIn: '1h' });
      const response = await request(app)
        .get(`${BASE_URL}/${NON_EXISTENT_ID}`)
        .set('Authorization', `Bearer ${roleToken}`);

      // Passes auth and reaches the controller (404, not 401/403)
      expect(response.status).toBe(404);
    });
  });

  // ---------------------------------------------------------------------------
  describe('Empty database results', () => {
    beforeAll(async () => {
      // Runs against the HireFlow_Test database only
      await prisma.application.deleteMany({});
    });

    test('should return 200 with an empty list when there are no applications', async () => {
      const response = await auth(request(app).get(BASE_URL));

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.count).toBe(0);
      expect(response.body.data).toEqual([]);
    });
  });

  // ---------------------------------------------------------------------------
  describe('POST /api/applications', () => {
    test('should return 400 when candidateId and jobId are missing', async () => {
      const response = await auth(request(app).post(BASE_URL)).send({});

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('candidateId and jobId are required');
    });

    test('should return 400 when request body is empty', async () => {
      const response = await auth(request(app).post(BASE_URL));

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('candidateId and jobId are required');
    });

    test('should return 400 when jobId is missing', async () => {
      const response = await auth(request(app).post(BASE_URL)).send({ candidateId: candidate.id });

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('candidateId and jobId are required');
    });

    test('should return 400 when candidateId is missing', async () => {
      const response = await auth(request(app).post(BASE_URL)).send({ jobId: openJob.id });

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('candidateId and jobId are required');
    });

    test.each([
      ['candidateId is a non-numeric string', { candidateId: 'abc', jobId: 1 }],
      ['candidateId is negative', { candidateId: -1, jobId: 1 }],
      ['candidateId is a decimal', { candidateId: 1.5, jobId: 1 }],
      ['jobId is a non-numeric string', { candidateId: 1, jobId: 'xyz' }],
      ['jobId is negative', { candidateId: 1, jobId: -5 }],
      ['jobId is an object', { candidateId: 1, jobId: { id: 1 } }],
    ])('should return 400 when %s', async (_label, body) => {
      const response = await auth(request(app).post(BASE_URL)).send(body);

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('candidateId and jobId must be positive integers');
    });

    test('should return 404 when candidate does not exist', async () => {
      const response = await auth(request(app).post(BASE_URL)).send({
        candidateId: NON_EXISTENT_ID,
        jobId: openJob.id,
      });

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Candidate not found');
    });

    test('should return 404 when job does not exist', async () => {
      const response = await auth(request(app).post(BASE_URL)).send({
        candidateId: candidate.id,
        jobId: NON_EXISTENT_ID,
      });

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Job not found');
    });

    test('should return 400 when job is not open', async () => {
      const response = await auth(request(app).post(BASE_URL)).send({
        candidateId: candidate.id,
        jobId: closedJob.id,
      });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Cannot apply to a job that is not open');
    });

    test('should create an application and return 201', async () => {
      const response = await auth(request(app).post(BASE_URL)).send({
        candidateId: candidate.id,
        jobId: openJob.id,
        notes: 'Strong profile',
      });

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Application created successfully');
      expect(response.body.data).toMatchObject({
        candidateId: candidate.id,
        jobId: openJob.id,
        status: 'applied',
        notes: 'Strong profile',
      });
      expect(response.body.data.candidate.id).toBe(candidate.id);
      expect(response.body.data.job.id).toBe(openJob.id);
    });

    test('should accept numeric string IDs', async () => {
      const response = await auth(request(app).post(BASE_URL)).send({
        candidateId: String(secondCandidate.id),
        jobId: String(openJob.id),
      });

      expect(response.status).toBe(201);
      expect(response.body.data.candidateId).toBe(secondCandidate.id);
      expect(response.body.data.notes).toBeNull();
    });

    test('should return 409 when candidate already applied to the job', async () => {
      const response = await auth(request(app).post(BASE_URL)).send({
        candidateId: candidate.id,
        jobId: openJob.id,
      });

      expect(response.status).toBe(409);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('This candidate has already been assigned to this job');
    });
  });

  // ---------------------------------------------------------------------------
  describe('GET /api/applications', () => {
    test('should return 200 with a list of applications', async () => {
      const response = await auth(request(app).get(BASE_URL));

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
      expect(response.body.count).toBe(response.body.data.length);
    });

    test('should include candidate and job details', async () => {
      const response = await auth(request(app).get(BASE_URL));

      const created = response.body.data.find(
        (a) => a.candidateId === candidate.id && a.jobId === openJob.id
      );
      expect(created).toBeDefined();
      expect(created.candidate).toMatchObject({ id: candidate.id, fullName: candidate.fullName });
      expect(created.job).toMatchObject({ id: openJob.id, title: openJob.title });
    });

    test('should return applications ordered by appliedAt descending', async () => {
      const response = await auth(request(app).get(BASE_URL));

      const dates = response.body.data.map((a) => new Date(a.appliedAt).getTime());
      const sorted = [...dates].sort((a, b) => b - a);
      expect(dates).toEqual(sorted);
    });
  });

  // ---------------------------------------------------------------------------
  describe('GET /api/applications/:id', () => {
    let application;

    beforeAll(async () => {
      application = await prisma.application.findUnique({
        where: { candidateId_jobId: { candidateId: candidate.id, jobId: openJob.id } },
      });
    });

    test.each(['abc', '0', '-1', '1.5'])('should return 400 for invalid id "%s"', async (id) => {
      const response = await auth(request(app).get(`${BASE_URL}/${id}`));

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Invalid application ID');
    });

    test('should return 404 when application does not exist', async () => {
      const response = await auth(request(app).get(`${BASE_URL}/${NON_EXISTENT_ID}`));

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Application not found');
    });

    test('should return 200 with the application', async () => {
      const response = await auth(request(app).get(`${BASE_URL}/${application.id}`));

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toMatchObject({
        id: application.id,
        candidateId: candidate.id,
        jobId: openJob.id,
      });
      expect(response.body.data.candidate.id).toBe(candidate.id);
      expect(response.body.data.job.id).toBe(openJob.id);
    });
  });

  // ---------------------------------------------------------------------------
  describe('PUT /api/applications/:id', () => {
    let application;

    beforeAll(async () => {
      application = await prisma.application.findUnique({
        where: { candidateId_jobId: { candidateId: candidate.id, jobId: openJob.id } },
      });
    });

    test('should return 400 for invalid id', async () => {
      const response = await auth(request(app).put(`${BASE_URL}/abc`)).send({ status: 'shortlisted' });

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('Invalid application ID');
    });

    test('should return 400 when neither status nor notes is provided', async () => {
      const response = await auth(request(app).put(`${BASE_URL}/${application.id}`)).send({});

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('At least one of status or notes must be provided');
    });

    test('should return 400 when request body is empty', async () => {
      const response = await auth(request(app).put(`${BASE_URL}/${application.id}`));

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('At least one of status or notes must be provided');
    });

    test.each([
      ['empty string', ''],
      ['whitespace', '   '],
      ['number', 123],
      ['null', null],
    ])('should return 400 when status is %s', async (_label, status) => {
      const response = await auth(request(app).put(`${BASE_URL}/${application.id}`)).send({ status });

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('Status must be a non-empty string');
    });

    test.each([
      ['number', 123],
      ['object', { text: 'note' }],
      ['boolean', true],
    ])('should return 400 when notes is a %s', async (_label, notes) => {
      const response = await auth(request(app).put(`${BASE_URL}/${application.id}`)).send({ notes });

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('Notes must be a string or null');
    });

    test('should return 404 when application does not exist', async () => {
      const response = await auth(request(app).put(`${BASE_URL}/${NON_EXISTENT_ID}`)).send({
        status: 'shortlisted',
      });

      expect(response.status).toBe(404);
      expect(response.body.message).toBe('Application not found');
    });

    test('should update status (trimmed) and return 200', async () => {
      const response = await auth(request(app).put(`${BASE_URL}/${application.id}`)).send({
        status: '  shortlisted  ',
      });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Application updated successfully');
      expect(response.body.data.status).toBe('shortlisted');
      expect(response.body.data.candidate.id).toBe(candidate.id);
      expect(response.body.data.job.id).toBe(openJob.id);
    });

    test('should update notes only and keep status unchanged', async () => {
      const response = await auth(request(app).put(`${BASE_URL}/${application.id}`)).send({
        notes: 'Interview scheduled',
      });

      expect(response.status).toBe(200);
      expect(response.body.data.notes).toBe('Interview scheduled');
      expect(response.body.data.status).toBe('shortlisted');
    });

    test('should clear notes when null is sent', async () => {
      const response = await auth(request(app).put(`${BASE_URL}/${application.id}`)).send({
        notes: null,
      });

      expect(response.status).toBe(200);
      expect(response.body.data.notes).toBeNull();
    });

    test('should update status and notes together', async () => {
      const response = await auth(request(app).put(`${BASE_URL}/${application.id}`)).send({
        status: 'interview',
        notes: 'Round 1',
      });

      expect(response.status).toBe(200);
      expect(response.body.data).toMatchObject({ status: 'interview', notes: 'Round 1' });

      const saved = await prisma.application.findUnique({ where: { id: application.id } });
      expect(saved).toMatchObject({ status: 'interview', notes: 'Round 1' });
    });
  });

  // ---------------------------------------------------------------------------
  describe('DELETE /api/applications/:id', () => {
    let application;

    beforeAll(async () => {
      application = await prisma.application.findUnique({
        where: { candidateId_jobId: { candidateId: secondCandidate.id, jobId: openJob.id } },
      });
    });

    test('should return 400 for invalid id', async () => {
      const response = await auth(request(app).delete(`${BASE_URL}/abc`));

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('Invalid application ID');
    });

    test('should return 404 when application does not exist', async () => {
      const response = await auth(request(app).delete(`${BASE_URL}/${NON_EXISTENT_ID}`));

      expect(response.status).toBe(404);
      expect(response.body.message).toBe('Application not found');
    });

    test('should delete the application and return 200', async () => {
      const response = await auth(request(app).delete(`${BASE_URL}/${application.id}`));

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Application deleted successfully');

      const deleted = await prisma.application.findUnique({ where: { id: application.id } });
      expect(deleted).toBeNull();
    });

    test('should return 404 when fetching a deleted application', async () => {
      const response = await auth(request(app).get(`${BASE_URL}/${application.id}`));

      expect(response.status).toBe(404);
    });

    test('should return 404 when deleting an already deleted application', async () => {
      const response = await auth(request(app).delete(`${BASE_URL}/${application.id}`));

      expect(response.status).toBe(404);
    });
  });

  // ---------------------------------------------------------------------------
  describe('Sorting verification', () => {
    let older;
    let newer;

    beforeAll(async () => {
      // Created directly with explicit dates so ordering is deterministic
      older = await prisma.application.create({
        data: { candidateId: candidate.id, jobId: closedJob.id, appliedAt: new Date('2020-01-01') },
      });
      newer = await prisma.application.create({
        data: { candidateId: secondCandidate.id, jobId: closedJob.id, appliedAt: new Date('2030-01-01') },
      });
    });

    afterAll(async () => {
      await prisma.application.deleteMany({ where: { id: { in: [older.id, newer.id] } } });
    });

    test('should list the newest application first and the oldest last', async () => {
      const response = await auth(request(app).get(BASE_URL));
      const ids = response.body.data.map((a) => a.id);

      expect(ids[0]).toBe(newer.id);
      expect(ids[ids.length - 1]).toBe(older.id);
    });
  });

  // ---------------------------------------------------------------------------
  describe('Database constraint handling', () => {
    test('should reject a duplicate candidate/job pair at the database level (P2002)', async () => {
      await expect(
        prisma.application.create({ data: { candidateId: candidate.id, jobId: openJob.id } })
      ).rejects.toMatchObject({ code: 'P2002' });
    });

    test('should reject an application referencing a non-existent candidate (P2003)', async () => {
      await expect(
        prisma.application.create({ data: { candidateId: NON_EXISTENT_ID, jobId: openJob.id } })
      ).rejects.toMatchObject({ code: 'P2003' });
    });

    test('should cascade-delete applications when their job is deleted', async () => {
      const tempJob = await prisma.job.create({
        data: { title: 'Temp Job', description: 'Cascade test', recruiterId: userId },
      });
      const tempApp = await prisma.application.create({
        data: { candidateId: thirdCandidate.id, jobId: tempJob.id },
      });

      await prisma.job.delete({ where: { id: tempJob.id } });

      const found = await prisma.application.findUnique({ where: { id: tempApp.id } });
      expect(found).toBeNull();
    });

    test('should cascade-delete applications when their candidate is deleted', async () => {
      const tempCandidate = await prisma.candidate.create({ data: { fullName: 'Temp Candidate' } });
      const tempApp = await prisma.application.create({
        data: { candidateId: tempCandidate.id, jobId: openJob.id },
      });

      await prisma.candidate.delete({ where: { id: tempCandidate.id } });

      const found = await prisma.application.findUnique({ where: { id: tempApp.id } });
      expect(found).toBeNull();
    });
  });

  // ---------------------------------------------------------------------------
  describe('Concurrent duplicate application attempts', () => {
    test('should create exactly one application and return 409 for the rest', async () => {
      const ATTEMPTS = 10;
      const responses = await Promise.all(
        Array.from({ length: ATTEMPTS }, () =>
          auth(request(app).post(BASE_URL)).send({ candidateId: thirdCandidate.id, jobId: openJob.id })
        )
      );

      const statuses = responses.map((r) => r.status);
      expect(statuses.filter((s) => s === 201)).toHaveLength(1);
      expect(statuses.filter((s) => s === 409)).toHaveLength(ATTEMPTS - 1);

      const count = await prisma.application.count({
        where: { candidateId: thirdCandidate.id, jobId: openJob.id },
      });
      expect(count).toBe(1);
    });
  });
});
