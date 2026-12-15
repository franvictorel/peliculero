
require('dotenv').config();

const express = require('express');
const path = require('path');
const movieRoutes = require('./routes/movie_routes');
const app = express();
const PORT = process.env.PORT || 3000;
const { pool, testConnection } = require('./config/database');
const authRoutes = require('./routes/auth_routes');
const cookieParser = require('cookie-parser');
const libraryRoutes = require('./routes/library_routes');
const profileRoutes = require('./routes/profile_routes');
const socialRoutes = require('./routes/social_routes');
const activityRoutes = require('./routes/activity_routes');
const recommendationRoutes = require(
    './routes/recommendation_routes'
);
const reviewRoutes = require('./routes/review_routes');
const diaryRoutes = require('./routes/diary_routes');
const personRoutes = require('./routes/person_routes');
const statsRoutes = require('./routes/stats_routes');

// Middlewares
app.use(express.json());
app.use(cookieParser());
app.use('/api/library', libraryRoutes);
app.use('/api/auth', authRoutes);
app.use(express.static(path.join(__dirname, '../public')));
app.use('/api/profiles', profileRoutes);
app.use('/api/social', socialRoutes);
app.use('/api/activity', activityRoutes);
app.use('/api/recommendations', recommendationRoutes);
// Movie routes
app.use('/api/movies', movieRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/diary', diaryRoutes);
app.use('/api/people', personRoutes);
app.use('/api/stats', statsRoutes);

// Health check
app.get('/api/health', (req, res) => {
    res.status(200).json({
        status: 'ok',
        application: 'Peliculero',
        version: '0.1.0'
    });
});

app.get('/api/health/database', async (req, res) => {
    try {
        await pool.query('SELECT 1');

        res.status(200).json({
            status: 'ok',
            database: 'connected'
        });

    } catch (error) {
        console.error('Database health check failed:', error.message);

        res.status(503).json({
            status: 'error',
            database: 'disconnected'
        });
    }
});

// Start server
async function startServer() {
    try {

        if (!process.env.JWT_SECRET) {
            throw new Error('JWT_SECRET is not configured');
        }

        await testConnection();

        app.listen(PORT, () => {
            console.log(`Peliculero running on http://localhost:${PORT}`);
        });

    } catch (error) {
        console.error('Error starting server:', error.message);
        await pool.end();
        process.exit(1);
    }
}

startServer();



