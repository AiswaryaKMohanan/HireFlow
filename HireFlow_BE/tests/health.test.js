import app from "../src/app"
import request from 'supertest';

describe('Health checkup API',()=>{
    test('should return 200 when server is healthy',async()=>{
        const response = await request(app).get('/health');
        expect(response.status).toBe(200);

    })
})