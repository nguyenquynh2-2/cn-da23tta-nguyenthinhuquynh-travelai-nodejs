const express = require('express');
const { listMealPlaces } = require('../controllers/mealController');

const router = express.Router();

router.get('/meal-places', listMealPlaces);

module.exports = router;
