import express from 'express';
import { spawn } from 'child_process';
const router = express.Router();

// GEE weather integration via Python script
router.get('/', async (req, res) => {
  const { lat, lon } = req.query;
  if (!lat || !lon) {
    return res.status(400).json({ error: 'Latitude and longitude are required.' });
  }

  const pythonProcess = spawn('python', [
    './services/gee_weather.py', lat, lon
  ]);

  let data = '';
  let error = '';
  pythonProcess.stdout.on('data', (chunk) => {
    data += chunk.toString();
  });
  pythonProcess.stderr.on('data', (chunk) => {
    error += chunk.toString();
  });
  pythonProcess.on('close', (code) => {
    if (error) {
      return res.status(500).json({ error: error.trim() });
    }
    try {
      const result = JSON.parse(data);
      res.json(result);
    } catch (e) {
      res.status(500).json({ error: 'Failed to parse weather data', details: e.message, raw: data });
    }
  });
});

export default router;
