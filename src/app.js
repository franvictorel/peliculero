
require('dotenv').config();

const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Middlewares
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

// Health check endpoint
app.get('/api/health', (req, res) => {
    res.status(200).json({
        status: 'ok',
        application: 'Peliculero',
        version: '0.1.0'
    });
});

// Start server
app.listen(PORT, () => {
    console.log(`Peliculero running at http://localhost:${PORT}`);
});
