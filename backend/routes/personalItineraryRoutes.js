const express = require('express');
const requireSession = require('../middleware/requireSession');
const {
    listItineraries,
    getPreferenceHistory,
    saveItinerary,
    renameItinerary,
    removeItinerary
} = require('../controllers/personalItineraryController');

const router = express.Router();

router.use(requireSession);
router.get('/', listItineraries);
router.get('/preferences/history', getPreferenceHistory);
router.post('/', saveItinerary);
router.patch('/:id/name', renameItinerary);
router.delete('/:id', removeItinerary);

module.exports = router;
