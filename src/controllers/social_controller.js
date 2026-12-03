const socialRepository = require('../repositories/social_repository');


// =========================
// HELPERS
// =========================

function isValidUsername(username) {

    return typeof username === 'string'
        && /^[a-zA-Z0-9_]{3,30}$/.test(username);
}


// =========================
// SEARCH USERS
// =========================

async function searchUsers(req, res) {

    const { q } = req.query;

    if (typeof q !== 'string') {

        return res.status(400).json({
            message: 'La búsqueda no es válida.'
        });
    }

    const query = q.trim();

    if (query.length < 2 || query.length > 60) {

        return res.status(400).json({
            message: 'La búsqueda debe tener entre 2 y 60 caracteres.'
        });
    }

    try {

        const users = await socialRepository.searchUsers(query);

        return res.status(200).json({
            users
        });

    } catch (error) {

        console.error('Error al buscar usuarios:', error);

        return res.status(500).json({
            message: 'No se pudieron buscar los usuarios.'
        });
    }
}


// =========================
// FOLLOW USER
// =========================

async function followUser(req, res) {

    const followerId = req.user.id;
    const { username } = req.params;

    if (!isValidUsername(username)) {

        return res.status(400).json({
            message: 'Nombre de usuario inválido.'
        });
    }

    try {

        const targetUser =
            await socialRepository.findUserByUsername(username);

        if (!targetUser) {

            return res.status(404).json({
                message: 'El usuario no existe.'
            });
        }

        if (followerId === targetUser.id) {

            return res.status(400).json({
                message: 'No podés seguirte a vos mismo.'
            });
        }

        const created = await socialRepository.followUser(
            followerId,
            targetUser.id
        );

        return res.status(created ? 201 : 200).json({

            message: created
                ? 'Ahora seguís a este usuario.'
                : 'Ya seguís a este usuario.',

            isFollowing: true
        });

    } catch (error) {

        console.error('Error al seguir usuario:', error);

        return res.status(500).json({
            message: 'No se pudo seguir al usuario.'
        });
    }
}


// =========================
// UNFOLLOW USER
// =========================

async function unfollowUser(req, res) {

    const followerId = req.user.id;
    const { username } = req.params;

    if (!isValidUsername(username)) {

        return res.status(400).json({
            message: 'Nombre de usuario inválido.'
        });
    }

    try {

        const targetUser =
            await socialRepository.findUserByUsername(username);

        if (!targetUser) {

            return res.status(404).json({
                message: 'El usuario no existe.'
            });
        }

        const removed = await socialRepository.unfollowUser(
            followerId,
            targetUser.id
        );

        return res.status(200).json({

            message: removed
                ? 'Dejaste de seguir a este usuario.'
                : 'No seguías a este usuario.',

            isFollowing: false
        });

    } catch (error) {

        console.error('Error al dejar de seguir usuario:', error);

        return res.status(500).json({
            message: 'No se pudo dejar de seguir al usuario.'
        });
    }
}


// =========================
// GET FOLLOW STATUS
// =========================

async function getFollowStatus(req, res) {

    const followerId = req.user.id;
    const { username } = req.params;

    if (!isValidUsername(username)) {

        return res.status(400).json({
            message: 'Nombre de usuario inválido.'
        });
    }

    try {

        const targetUser =
            await socialRepository.findUserByUsername(username);

        if (!targetUser) {

            return res.status(404).json({
                message: 'El usuario no existe.'
            });
        }

        const isFollowing = await socialRepository.isFollowing(
            followerId,
            targetUser.id
        );

        return res.status(200).json({
            isFollowing
        });

    } catch (error) {

        console.error('Error al consultar seguimiento:', error);

        return res.status(500).json({
            message: 'No se pudo consultar el seguimiento.'
        });
    }
}


// =========================
// GET FOLLOWERS
// =========================

async function getFollowers(req, res) {

    const { username } = req.params;

    if (!isValidUsername(username)) {

        return res.status(400).json({
            message: 'Nombre de usuario inválido.'
        });
    }

    try {

        const user =
            await socialRepository.findUserByUsername(username);

        if (!user) {

            return res.status(404).json({
                message: 'El usuario no existe.'
            });
        }

        const followers =
            await socialRepository.getFollowers(user.id);

        return res.status(200).json({
            count: followers.length,
            followers
        });

    } catch (error) {

        console.error('Error al obtener seguidores:', error);

        return res.status(500).json({
            message: 'No se pudieron obtener los seguidores.'
        });
    }
}


// =========================
// GET FOLLOWING
// =========================

async function getFollowing(req, res) {

    const { username } = req.params;

    if (!isValidUsername(username)) {

        return res.status(400).json({
            message: 'Nombre de usuario inválido.'
        });
    }

    try {

        const user =
            await socialRepository.findUserByUsername(username);

        if (!user) {

            return res.status(404).json({
                message: 'El usuario no existe.'
            });
        }

        const following =
            await socialRepository.getFollowing(user.id);

        return res.status(200).json({
            count: following.length,
            following
        });

    } catch (error) {

        console.error('Error al obtener seguidos:', error);

        return res.status(500).json({
            message: 'No se pudieron obtener los seguidos.'
        });
    }
}


// =========================
// EXPORTS
// =========================

module.exports = {
    searchUsers,
    followUser,
    unfollowUser,
    getFollowStatus,
    getFollowers,
    getFollowing
};