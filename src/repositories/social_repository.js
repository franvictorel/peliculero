const { pool } = require('../config/database');
const { createActivity } = require('./activity_repository');

async function searchUsers(query) {
    const searchTerm = `%${query}%`;
    const prefixTerm = `${query}%`;
    const [rows] = await pool.execute(`SELECT u.id, u.username, u.display_name, u.bio, u.avatar_url,
        (SELECT COUNT(*) FROM user_follows uf WHERE uf.following_id = u.id) AS followers_count
        FROM users u WHERE u.username LIKE ? OR u.display_name LIKE ?
        ORDER BY CASE WHEN u.username = ? THEN 0 WHEN u.username LIKE ? THEN 1 ELSE 2 END, u.username ASC LIMIT 20`,
        [searchTerm, searchTerm, query, prefixTerm]);
    return rows;
}

async function findUserByUsername(username) {
    const [rows] = await pool.execute(`SELECT id, username, display_name, avatar_url FROM users WHERE username = ?`, [username]);
    return rows[0] || null;
}

async function followUser(followerId, followingId) {
    const connection = await pool.getConnection();
    try {
        await connection.beginTransaction();
        try {
            await connection.execute(`INSERT INTO user_follows (follower_id, following_id) VALUES (?, ?)`, [followerId, followingId]);
        } catch (error) {
            if (error.code === 'ER_DUP_ENTRY') {
                await connection.rollback();
                return false;
            }
            throw error;
        }
        await createActivity({ userId: followerId, activityType: 'user_followed', targetUserId: followingId }, connection);
        await connection.commit();
        return true;
    } catch (error) {
        await connection.rollback();
        throw error;
    } finally {
        connection.release();
    }
}

async function unfollowUser(followerId, followingId) {
    const [result] = await pool.execute(`DELETE FROM user_follows WHERE follower_id = ? AND following_id = ?`, [followerId, followingId]);
    return result.affectedRows > 0;
}

async function isFollowing(followerId, followingId) {
    const [rows] = await pool.execute(`SELECT 1 FROM user_follows WHERE follower_id = ? AND following_id = ? LIMIT 1`, [followerId, followingId]);
    return rows.length > 0;
}

async function getFollowers(userId) {
    const [rows] = await pool.execute(`SELECT u.id, u.username, u.display_name, u.avatar_url, u.bio, uf.created_at AS followed_at
        FROM user_follows uf INNER JOIN users u ON uf.follower_id = u.id WHERE uf.following_id = ?
        ORDER BY uf.created_at DESC, u.id DESC`, [userId]);
    return rows;
}

async function getFollowing(userId) {
    const [rows] = await pool.execute(`SELECT u.id, u.username, u.display_name, u.avatar_url, u.bio, uf.created_at AS followed_at
        FROM user_follows uf INNER JOIN users u ON uf.following_id = u.id WHERE uf.follower_id = ?
        ORDER BY uf.created_at DESC, u.id DESC`, [userId]);
    return rows;
}

module.exports = { searchUsers, findUserByUsername, followUser, unfollowUser, isFollowing, getFollowers, getFollowing };
