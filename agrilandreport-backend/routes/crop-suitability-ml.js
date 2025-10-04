import express from 'express';
import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';

const router = express.Router();
const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Crop Suitability ML Model Endpoint
router.post('/crop-suitability', async (req, res) => {
    const { N, P, K, ph, soil_moisture, organic_matter, crop_name } = req.body;
    // Validate input
    if ([N, P, K, ph, soil_moisture, organic_matter, crop_name].some(v => v === undefined || v === '')) {
        return res.status(400).json({ error: 'Missing required fields.' });
    }
    // Build arguments for Python script
    const args = [
        N,
        P,
        K,
        ph,
        soil_moisture,
        organic_matter,
        crop_name
    ].map(String);
    const pyProcess = spawn('python', ['crop_suitability.py', ...args], {
        cwd: __dirname + '/../',
        shell: true
    });
    let output = '';
    let errorOutput = '';
    pyProcess.stdout.on('data', data => {
        output += data.toString();
    });
    pyProcess.stderr.on('data', data => {
        errorOutput += data.toString();
    });
    pyProcess.on('close', code => {
        if (code !== 0 || errorOutput) {
            return res.status(500).json({ error: 'Python script error', details: errorOutput || output });
        }
        // Parse output for suitability
        const match = output.match(/Suitability:\s*(\w+)/);
        if (match) {
            return res.json({ suitability: match[1] });
        } else {
            return res.status(500).json({ error: 'Could not parse suitability result', details: output });
        }
    });
});

export { router as default };
