const MealPlace = require('../models/MealPlace');

async function getMealPlaces() {
    return MealPlace.find().sort({ Ten: 1 }).lean();
}

module.exports = { getMealPlaces };
