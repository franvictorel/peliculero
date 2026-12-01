
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const userRepository = require('../repositories/user_repository');

const SALT_ROUNDS = 12;
const { COOKIE_NAME, COOKIE_OPTIONS } = require('../config/auth');

function generateToken(userId) {
    return jwt.sign(
        { id: userId },
        process.env.JWT_SECRET,
        {
            algorithm: 'HS256',
            expiresIn: process.env.JWT_EXPIRES_IN || '24h'
        }
    );
}

async function register(req, res) {
    try {
        let { username, email, password } = req.body || {};

        // Validate required fields
        if (
            typeof username !== 'string' ||
            typeof email !== 'string' ||
            typeof password !== 'string'
        ) {
            return res.status(400).json({
                message: 'Todos los campos son obligatorios.'
            });
        }

        username = username.trim();
        email = email.trim().toLowerCase();

        // Validate username
        if (!/^[a-zA-Z0-9_]{3,30}$/.test(username)) {
            return res.status(400).json({
                message: 'El usuario debe tener entre 3 y 30 caracteres y solo puede contener letras, números y guiones bajos.'
            });
        }

        // Validate email
        if (
            email.length > 254 ||
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        ) {
            return res.status(400).json({
                message: 'El correo electrónico no es válido.'
            });
        }

        // Validate password
        if (
            password.length < 8 ||
            Buffer.byteLength(password, 'utf8') > 72
        ) {
            return res.status(400).json({
                message: 'La contraseña debe tener al menos 8 caracteres y no superar los 72 bytes.'
            });
        }

        // Check existing email
        const existingEmail =
            await userRepository.findUserByEmail(email);

        if (existingEmail) {
            return res.status(409).json({
                message: 'El correo electrónico ya está registrado.'
            });
        }

        // Check existing username
        const existingUsername =
            await userRepository.findUserByUsername(username);

        if (existingUsername) {
            return res.status(409).json({
                message: 'El nombre de usuario ya está ocupado.'
            });
        }

        // Hash password
        const passwordHash = await bcrypt.hash(
            password,
            SALT_ROUNDS
        );

        // Create user
        const userId = await userRepository.createUser(
            username,
            email,
            passwordHash
        );

        return res.status(201).json({
            message: 'Usuario registrado correctamente.',
            user: {
                id: userId,
                username,
                email
            }
        });

    } catch (error) {
        if (error.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({
                message: 'El usuario o correo ya está registrado.'
            });
        }

        console.error('Registration error:', error.message);

        return res.status(500).json({
            message: 'Error interno del servidor.'
        });
    }
}

async function login(req, res) {
    try {
        let { email, password } = req.body || {};

        if (
            typeof email !== 'string' ||
            typeof password !== 'string' ||
            !email.trim() ||
            !password ||
            Buffer.byteLength(password, 'utf8') > 72
        ) {
            return res.status(400).json({
                message: 'Ingresá un correo y una contraseña válidos.'
            });
        }

        email = email.trim().toLowerCase();

        const user = await userRepository.findUserByEmail(email);

        if (!user) {
            return res.status(401).json({
                message: 'Correo o contraseña incorrectos.'
            });
        }

        const validPassword = await bcrypt.compare(
            password,
            user.password_hash
        );

        if (!validPassword) {
            return res.status(401).json({
                message: 'Correo o contraseña incorrectos.'
            });
        }

        const token = generateToken(user.id);

        res.cookie(COOKIE_NAME, token, {
            ...COOKIE_OPTIONS,
            maxAge: 24 * 60 * 60 * 1000
        });

        return res.status(200).json({
            message: 'Sesión iniciada correctamente.',
            user: {
                id: user.id,
                username: user.username,
                email: user.email
            }
        });

    } catch (error) {
        console.error('Login error:', error.message);

        return res.status(500).json({
            message: 'Error interno del servidor.'
        });
    }
}


async function getMe(req, res) {
    try {
        const userId = req.user.id;

        const user = await userRepository.findUserById(userId);

        if (!user) {
            return res.status(401).json({
                message: 'El usuario ya no existe.'
            });
        }

        return res.status(200).json({
            user
        });

    } catch (error) {
        console.error('Get profile error:', error.message);

        return res.status(500).json({
            message: 'Error interno del servidor.'
        });
    }
}

function logout(req, res) {
    res.clearCookie(COOKIE_NAME, COOKIE_OPTIONS);

    return res.status(200).json({
        message: 'Sesión cerrada correctamente.'
    });
}


module.exports = {
    register,
    login,
    logout,
    getMe
};
