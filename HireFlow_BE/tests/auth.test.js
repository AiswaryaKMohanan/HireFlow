import request from 'supertest';
import app from '../src/app.js';

describe('Authentication API', () => {
  describe('POST /api/auth/login', () => {
    test('should return 400 when email and password are missing', async () => {
      const response = await request(app)
        .post('/api/auth/login')
        .send({});

      expect(response.status).toBe(400);
    });
  });
});