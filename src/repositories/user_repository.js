
const { pool } = require('../config/database');

async function createUser(username, email, passwordHash) {
    const [result] = await pool.execute(
        `INSERT INTO users (username, email, password_hash)
         VALUES (?, ?, ?)`,
        [username, email, passwordHash]
    );

    return result.insertId;
}

async function findUserByEmail(email) {
    const [rows] = await pool.execute(
        `SELECT id, username, email, password_hash, created_at
         FROM users
         WHERE email = ?`,
        [email]
    );

    return rows[0] || null;
}

async function findUserByUsername(username) {
    const [rows] = await pool.execute(
        `SELECT id, username, email, created_at
         FROM users
         WHERE username = ?`,
        [username]
    );

    return rows[0] || null;
}

async function findUserById(id) {
    const [rows] = await pool.execute(
        `SELECT id, username, email, created_at, updated_at
         FROM users
         WHERE id = ?`,
        [id]
    );

    return rows[0] || null;
}

module.exports = {
    createUser,
    findUserByEmail,
    findUserByUsername,
    findUserById
};
