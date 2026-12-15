const express = require('express');

const personController = require(
    '../controllers/person_controller'
);

const {
    optionalAuthentication
} = require('../middlewares/auth_middleware');

const router = express.Router();

router.get(
    '/:id',
    personController.getPersonDetails
);

router.get(
    '/:id/filmography',
    optionalAuthentication,
    personController.getFilmography
);

module.exports = router;
