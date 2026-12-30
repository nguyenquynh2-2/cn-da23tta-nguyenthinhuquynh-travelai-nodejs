const express = require('express');
const { listTravelData } = require('../controllers/travelDataController');

const router = express.Router();

router.get('/travel-data', listTravelData);

module.exports = router;
