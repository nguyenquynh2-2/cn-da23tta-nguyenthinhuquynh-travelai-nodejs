const express = require('express');
const { geocodeDeparture, reverseGeocodeDeparture } = require('../controllers/geocodingController');

const router = express.Router();

router.get('/geocode', geocodeDeparture);
router.get('/reverse-geocode', reverseGeocodeDeparture);

module.exports = router;
