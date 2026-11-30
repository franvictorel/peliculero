
require('dotenv').config();

const express = require('express');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(express.json());

// Main route
app.get('/', (req, res) => {
    res.send('¡Bienvenido a Peliculero!');
});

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
