import request from 'supertest';
import jwt from 'jsonwebtoken';
import app from '../src/app.js';
import prisma from '../src/config/prisma.js';
import { config } from '../src/config/env.js';

const BASE_URL = '/api/candidates';
const NON_EXISTENT_ID = 999999999;

const CANDIDATE_FIELDS = [
  'id',
  'fullName',
  'email',
  'phone',
  'passportNo',
  'jobProfile',
  'stage',
  'recruiterId',
  'createdAt',
];

describe('Candidate API', () => {
  const suffix = Date.now();
  const uniqueEmail = (label) => `${label}.${suffix}@test.com`;

  let recruiter; // main recruiter used by most tests
  let otherRecruiter; // used for ownership checks
  let emptyRecruiter; // has no candidates
  let token;
  let otherToken;
  let emptyToken;

  const signToken = (user) =>
    jwt.sign({ userId: user.id, role: user.role }, config.jwtSecret, { expiresIn: '1h' });

  const createRecruiter = (label) =>
    prisma.user.create({
      data: {
        name: `Test ${label}`,
        email: uniqueEmail(`recruiter-${label}`),
        passwordHash: 'not-used-in-tests',
        role: 'recruiter',
      },
    });

  // Shortcut: create a candidate through the API as the main recruiter
  const createCandidate = (body, authToken = token) =>
    request(app).post(BASE_URL).set('Authorization', `Bearer ${authToken}`).send(body);

  beforeAll(async () => {
    recruiter = await createRecruiter('main');
    otherRecruiter = await createRecruiter('other');
    emptyRecruiter = await createRecruiter('empty');
    token = signToken(recruiter);
    otherToken = signToken(otherRecruiter);
    emptyToken = signToken(emptyRecruiter);
  });

  afterAll(async () => {
    const recruiterIds = [recruiter, otherRecruiter, emptyRecruiter]
      .filter(Boolean)
      .map((r) => r.id);
    await prisma.candidate.deleteMany({ where: { recruiterId: { in: recruiterIds } } });
    await prisma.user.deleteMany({ where: { id: { in: recruiterIds } } });
    await prisma.$disconnect();
  });

  // ===========================================================================
  // Essential tests
  // ===========================================================================

  describe('Create candidate successfully', () => {
    test('should create a candidate with all fields and return 201', async () => {
      const body = {
        fullName: 'John Doe',
        email: uniqueEmail('john'),
        phone: '+1-555-0100',
        passportNo: 'P1234567',
        jobProfile: 'Software Engineer',
      };

      const response = await createCandidate(body);

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Candidate created successfully');
      expect(response.body.data).toMatchObject({
        ...body,
        stage: 'registered',
        recruiterId: recruiter.id,
      });

      const saved = await prisma.candidate.findUnique({ where: { id: response.body.data.id } });
      expect(saved).not.toBeNull();
      expect(saved.recruiterId).toBe(recruiter.id);
    });

    test('should create a candidate with only fullName', async () => {
      const response = await createCandidate({ fullName: 'Minimal Candidate' });

      expect(response.status).toBe(201);
      expect(response.body.data).toMatchObject({
        fullName: 'Minimal Candidate',
        email: null,
        phone: null,
        passportNo: null,
        jobProfile: null,
      });
    });

    test('should trim fullName and normalize email to lowercase', async () => {
      const response = await createCandidate({
        fullName: '  Jane Smith  ',
        email: `  Jane.Smith.${suffix}@Test.COM  `,
      });

      expect(response.status).toBe(201);
      expect(response.body.data.fullName).toBe('Jane Smith');
      expect(response.body.data.email).toBe(`jane.smith.${suffix}@test.com`);
    });

    test('should assign the candidate to the logged-in recruiter, ignoring body recruiterId', async () => {
      const response = await createCandidate({
        fullName: 'Spoof Attempt',
        recruiterId: otherRecruiter.id,
      });

      expect(response.status).toBe(201);
      expect(response.body.data.recruiterId).toBe(recruiter.id);
    });
  });

  describe('Missing required fields', () => {
    test.each([
      ['body is empty', {}],
      ['fullName is missing', { email: uniqueEmail('nofullname') }],
      ['fullName is an empty string', { fullName: '' }],
      ['fullName is whitespace only', { fullName: '   ' }],
      ['fullName is not a string', { fullName: 12345 }],
      ['fullName is null', { fullName: null }],
    ])('should return 400 when %s', async (_label, body) => {
      const response = await createCandidate(body);

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Full name is required');
    });

    test('should return 400 when no request body is sent', async () => {
      const response = await request(app).post(BASE_URL).set('Authorization', `Bearer ${token}`);

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('Full name is required');
    });
  });

  describe('Invalid email', () => {
    test.each([
      'plainaddress',
      'missing-at-sign.com',
      'missing-domain@',
      '@missing-local.com',
      'no-tld@domain',
      'has space@test.com',
      'two@@test.com',
    ])('should return 400 for invalid email "%s"', async (email) => {
      const response = await createCandidate({ fullName: 'Bad Email', email });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Invalid email address');
    });

    test('should return 400 when email is not a string', async () => {
      const response = await createCandidate({ fullName: 'Bad Email', email: 12345 });

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('Invalid email address');
    });
  });

  describe('Duplicate email', () => {
    const email = uniqueEmail('duplicate');

    beforeAll(async () => {
      const response = await createCandidate({ fullName: 'Original', email });
      expect(response.status).toBe(201);
    });

    test('should return 409 when email already exists', async () => {
      const response = await createCandidate({ fullName: 'Copy', email });

      expect(response.status).toBe(409);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('A candidate with this email already exists');
    });

    test('should treat email duplicates case-insensitively', async () => {
      const response = await createCandidate({ fullName: 'Copy', email: email.toUpperCase() });

      expect(response.status).toBe(409);
    });

    test('should return 409 even when another recruiter owns the existing email', async () => {
      const response = await createCandidate({ fullName: 'Copy', email }, otherToken);

      expect(response.status).toBe(409);
    });

    test('should not create a second record', async () => {
      const count = await prisma.candidate.count({
        where: { email: { equals: email, mode: 'insensitive' } },
      });
      expect(count).toBe(1);
    });
  });

  describe('Fetch all candidates', () => {
    let mine;
    let theirs;

    beforeAll(async () => {
      mine = (await createCandidate({ fullName: 'Mine For List' })).body.data;
      theirs = (await createCandidate({ fullName: 'Theirs For List' }, otherToken)).body.data;
    });

    test('should return 200 with the candidates list', async () => {
      const response = await request(app).get(BASE_URL).set('Authorization', `Bearer ${token}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(Array.isArray(response.body.data)).toBe(true);
      expect(response.body.count).toBe(response.body.data.length);
      expect(response.body.data.map((c) => c.id)).toContain(mine.id);
    });

    test('should only return candidates belonging to the logged-in recruiter', async () => {
      const response = await request(app).get(BASE_URL).set('Authorization', `Bearer ${token}`);

      expect(response.body.data.every((c) => c.recruiterId === recruiter.id)).toBe(true);
      expect(response.body.data.map((c) => c.id)).not.toContain(theirs.id);
    });

    test('should return candidates ordered by createdAt descending', async () => {
      const response = await request(app).get(BASE_URL).set('Authorization', `Bearer ${token}`);

      const dates = response.body.data.map((c) => new Date(c.createdAt).getTime());
      expect(dates).toEqual([...dates].sort((a, b) => b - a));
    });
  });

  describe('Fetch candidate by ID', () => {
    let mine;
    let theirs;

    beforeAll(async () => {
      mine = (await createCandidate({ fullName: 'Fetch Me', email: uniqueEmail('fetchme') })).body
        .data;
      theirs = (await createCandidate({ fullName: 'Not Yours' }, otherToken)).body.data;
    });

    test('should return 200 with the candidate', async () => {
      const response = await request(app)
        .get(`${BASE_URL}/${mine.id}`)
        .set('Authorization', `Bearer ${token}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.data).toMatchObject({
        id: mine.id,
        fullName: 'Fetch Me',
        email: uniqueEmail('fetchme'),
      });
    });

    test('should return 404 when candidate does not exist', async () => {
      const response = await request(app)
        .get(`${BASE_URL}/${NON_EXISTENT_ID}`)
        .set('Authorization', `Bearer ${token}`);

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Candidate not found');
    });

    test("should return 404 for another recruiter's candidate", async () => {
      const response = await request(app)
        .get(`${BASE_URL}/${theirs.id}`)
        .set('Authorization', `Bearer ${token}`);

      expect(response.status).toBe(404);
    });
  });

  describe('Update candidate', () => {
    let candidate;
    let theirs;

    beforeAll(async () => {
      candidate = (
        await createCandidate({ fullName: 'Update Me', email: uniqueEmail('updateme') })
      ).body.data;
      theirs = (await createCandidate({ fullName: 'Not Yours To Update' }, otherToken)).body.data;
    });

    const update = (id, body, authToken = token) =>
      request(app).put(`${BASE_URL}/${id}`).set('Authorization', `Bearer ${authToken}`).send(body);

    test('should update fields and return 200', async () => {
      const response = await update(candidate.id, {
        fullName: '  Updated Name  ',
        phone: '+1-555-0199',
        jobProfile: 'Senior Engineer',
        stage: 'interview',
      });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Candidate updated successfully');
      expect(response.body.data).toMatchObject({
        id: candidate.id,
        fullName: 'Updated Name',
        phone: '+1-555-0199',
        jobProfile: 'Senior Engineer',
        stage: 'interview',
      });

      const saved = await prisma.candidate.findUnique({ where: { id: candidate.id } });
      expect(saved).toMatchObject({ fullName: 'Updated Name', stage: 'interview' });
    });

    test('should leave unspecified fields unchanged', async () => {
      const response = await update(candidate.id, { passportNo: 'X9999999' });

      expect(response.status).toBe(200);
      expect(response.body.data).toMatchObject({
        passportNo: 'X9999999',
        fullName: 'Updated Name',
        email: uniqueEmail('updateme'),
        stage: 'interview',
      });
    });

    test('should allow updating to its own current email', async () => {
      const response = await update(candidate.id, { email: uniqueEmail('updateme') });

      expect(response.status).toBe(200);
    });

    test('should allow clearing email with null', async () => {
      const response = await update(candidate.id, { email: null });

      expect(response.status).toBe(200);
      expect(response.body.data.email).toBeNull();
    });

    test('should return 400 when no fields are provided', async () => {
      const response = await update(candidate.id, {});

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('At least one field must be provided');
    });

    test('should return 400 when request body is missing', async () => {
      const response = await request(app)
        .put(`${BASE_URL}/${candidate.id}`)
        .set('Authorization', `Bearer ${token}`);

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('At least one field must be provided');
    });

    test.each([
      ['empty', ''],
      ['whitespace', '   '],
      ['not a string', 42],
      ['null', null],
    ])('should return 400 when fullName is %s', async (_label, fullName) => {
      const response = await update(candidate.id, { fullName });

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('Full name must be a non-empty string');
    });

    test.each([
      ['empty', ''],
      ['not a string', 42],
    ])('should return 400 when stage is %s', async (_label, stage) => {
      const response = await update(candidate.id, { stage });

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('Stage must be a non-empty string');
    });

    test('should return 400 when email is invalid', async () => {
      const response = await update(candidate.id, { email: 'not-an-email' });

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('Invalid email address');
    });

    test('should return 404 when candidate does not exist', async () => {
      const response = await update(NON_EXISTENT_ID, { fullName: 'Ghost' });

      expect(response.status).toBe(404);
      expect(response.body.message).toBe('Candidate not found');
    });

    test("should return 404 and not modify another recruiter's candidate", async () => {
      const response = await update(theirs.id, { fullName: 'Hijacked' });

      expect(response.status).toBe(404);

      const saved = await prisma.candidate.findUnique({ where: { id: theirs.id } });
      expect(saved.fullName).toBe('Not Yours To Update');
    });
  });

  describe('Delete candidate', () => {
    let candidate;
    let theirs;

    beforeAll(async () => {
      candidate = (await createCandidate({ fullName: 'Delete Me' })).body.data;
      theirs = (await createCandidate({ fullName: 'Not Yours To Delete' }, otherToken)).body.data;
    });

    const remove = (id, authToken = token) =>
      request(app).delete(`${BASE_URL}/${id}`).set('Authorization', `Bearer ${authToken}`);

    test('should delete the candidate and return 200', async () => {
      const response = await remove(candidate.id);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe('Candidate deleted successfully');

      const deleted = await prisma.candidate.findUnique({ where: { id: candidate.id } });
      expect(deleted).toBeNull();
    });

    test('should return 404 when fetching a deleted candidate', async () => {
      const response = await request(app)
        .get(`${BASE_URL}/${candidate.id}`)
        .set('Authorization', `Bearer ${token}`);

      expect(response.status).toBe(404);
    });

    test('should return 404 when deleting an already deleted candidate', async () => {
      const response = await remove(candidate.id);

      expect(response.status).toBe(404);
      expect(response.body.message).toBe('Candidate not found');
    });

    test("should return 404 and not delete another recruiter's candidate", async () => {
      const response = await remove(theirs.id);

      expect(response.status).toBe(404);

      const stillThere = await prisma.candidate.findUnique({ where: { id: theirs.id } });
      expect(stillThere).not.toBeNull();
    });
  });

  // ===========================================================================
  // Priority 2 — Additional tests
  // ===========================================================================

  describe('Invalid candidate IDs', () => {
    const INVALID_IDS = ['abc', '0', '-1', '1.5', '1e400'];

    test.each(INVALID_IDS)('GET should return 400 for id "%s"', async (id) => {
      const response = await request(app)
        .get(`${BASE_URL}/${id}`)
        .set('Authorization', `Bearer ${token}`);

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Invalid candidate ID');
    });

    test.each(INVALID_IDS)('PUT should return 400 for id "%s"', async (id) => {
      const response = await request(app)
        .put(`${BASE_URL}/${id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ fullName: 'Whatever' });

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('Invalid candidate ID');
    });

    test.each(INVALID_IDS)('DELETE should return 400 for id "%s"', async (id) => {
      const response = await request(app)
        .delete(`${BASE_URL}/${id}`)
        .set('Authorization', `Bearer ${token}`);

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('Invalid candidate ID');
    });
  });

  describe('Empty database', () => {
    test('should return 200 with an empty list when the recruiter has no candidates', async () => {
      const response = await request(app)
        .get(BASE_URL)
        .set('Authorization', `Bearer ${emptyToken}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.count).toBe(0);
      expect(response.body.data).toEqual([]);
    });
  });

  describe('Duplicate email during update', () => {
    let first;
    let second;
    let theirs;

    beforeAll(async () => {
      first = (await createCandidate({ fullName: 'First', email: uniqueEmail('first') })).body.data;
      second = (await createCandidate({ fullName: 'Second', email: uniqueEmail('second') })).body
        .data;
      theirs = (
        await createCandidate({ fullName: 'Theirs', email: uniqueEmail('theirs') }, otherToken)
      ).body.data;
    });

    const update = (id, body) =>
      request(app).put(`${BASE_URL}/${id}`).set('Authorization', `Bearer ${token}`).send(body);

    test("should return 409 when updating to another candidate's email", async () => {
      const response = await update(second.id, { email: first.email });

      expect(response.status).toBe(409);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('A candidate with this email already exists');
    });

    test('should return 409 regardless of email case', async () => {
      const response = await update(second.id, { email: first.email.toUpperCase() });

      expect(response.status).toBe(409);
    });

    test("should return 409 when the email belongs to another recruiter's candidate", async () => {
      const response = await update(second.id, { email: theirs.email });

      expect(response.status).toBe(409);
    });

    test('should leave the email unchanged after a rejected update', async () => {
      const saved = await prisma.candidate.findUnique({ where: { id: second.id } });
      expect(saved.email).toBe(uniqueEmail('second'));
    });
  });

  describe('Missing/invalid JWT', () => {
    const routes = [
      ['post', BASE_URL],
      ['get', BASE_URL],
      ['get', `${BASE_URL}/1`],
      ['put', `${BASE_URL}/1`],
      ['delete', `${BASE_URL}/1`],
    ];

    test.each(routes)('%s %s should return 401 without a token', async (method, url) => {
      const response = await request(app)[method](url);

      expect(response.status).toBe(401);
      expect(response.body.success).toBe(false);
      expect(response.body.message).toBe('Access token is required');
    });

    test.each(routes)('%s %s should return 401 with a malformed token', async (method, url) => {
      const response = await request(app)[method](url).set('Authorization', 'Bearer not.a.jwt');

      expect(response.status).toBe(401);
      expect(response.body.message).toBe('Invalid or expired token');
    });

    test('should return 401 when token is signed with a different secret', async () => {
      const forged = jwt.sign({ userId: recruiter.id, role: 'recruiter' }, 'wrong-secret');
      const response = await request(app).get(BASE_URL).set('Authorization', `Bearer ${forged}`);

      expect(response.status).toBe(401);
      expect(response.body.message).toBe('Invalid or expired token');
    });

    test('should return 401 when token is expired', async () => {
      const expired = jwt.sign(
        { userId: recruiter.id, role: 'recruiter', exp: Math.floor(Date.now() / 1000) - 60 },
        config.jwtSecret
      );
      const response = await request(app).get(BASE_URL).set('Authorization', `Bearer ${expired}`);

      expect(response.status).toBe(401);
      expect(response.body.message).toBe('Invalid or expired token');
    });

    test('should return 401 when Authorization header has no Bearer scheme', async () => {
      const response = await request(app).get(BASE_URL).set('Authorization', token);

      expect(response.status).toBe(401);
    });

    test('should no longer expose the unauthenticated /api/candidate route', async () => {
      const response = await request(app).delete('/api/candidate/1');

      expect(response.status).toBe(404);
    });
  });

  describe('Response structure validation', () => {
    let candidate;

    beforeAll(async () => {
      candidate = (
        await createCandidate({ fullName: 'Structure Check', email: uniqueEmail('structure') })
      ).body.data;
    });

    const expectCandidateShape = (c) => {
      expect(Object.keys(c).sort()).toEqual([...CANDIDATE_FIELDS].sort());
      expect(typeof c.id).toBe('number');
      expect(typeof c.fullName).toBe('string');
      expect(typeof c.stage).toBe('string');
      expect(typeof c.recruiterId).toBe('number');
      expect(Number.isNaN(Date.parse(c.createdAt))).toBe(false);
    };

    test('POST response has success, message and a full candidate object', async () => {
      const response = await createCandidate({ fullName: 'Shape On Create' });

      expect(response.headers['content-type']).toMatch(/application\/json/);
      expect(Object.keys(response.body).sort()).toEqual(['data', 'message', 'success']);
      expectCandidateShape(response.body.data);
    });

    test('GET list response has success, count and data array of candidates', async () => {
      const response = await request(app).get(BASE_URL).set('Authorization', `Bearer ${token}`);

      expect(Object.keys(response.body).sort()).toEqual(['count', 'data', 'success']);
      expect(typeof response.body.count).toBe('number');
      response.body.data.forEach(expectCandidateShape);
    });

    test('GET by id response has success and a candidate object', async () => {
      const response = await request(app)
        .get(`${BASE_URL}/${candidate.id}`)
        .set('Authorization', `Bearer ${token}`);

      expect(Object.keys(response.body).sort()).toEqual(['data', 'success']);
      expectCandidateShape(response.body.data);
    });

    test('PUT response has success, message and the updated candidate', async () => {
      const response = await request(app)
        .put(`${BASE_URL}/${candidate.id}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ jobProfile: 'Designer' });

      expect(Object.keys(response.body).sort()).toEqual(['data', 'message', 'success']);
      expectCandidateShape(response.body.data);
    });

    test('DELETE response has success and message only', async () => {
      const temp = (await createCandidate({ fullName: 'Shape On Delete' })).body.data;
      const response = await request(app)
        .delete(`${BASE_URL}/${temp.id}`)
        .set('Authorization', `Bearer ${token}`);

      expect(Object.keys(response.body).sort()).toEqual(['message', 'success']);
    });

    test('error responses have success: false and a message string', async () => {
      const responses = await Promise.all([
        createCandidate({}),
        request(app).get(`${BASE_URL}/abc`).set('Authorization', `Bearer ${token}`),
        request(app).get(`${BASE_URL}/${NON_EXISTENT_ID}`).set('Authorization', `Bearer ${token}`),
        request(app).get(BASE_URL),
      ]);

      responses.forEach((response) => {
        expect(response.body.success).toBe(false);
        expect(typeof response.body.message).toBe('string');
        expect(response.body.message.length).toBeGreaterThan(0);
      });
    });
  });
});
