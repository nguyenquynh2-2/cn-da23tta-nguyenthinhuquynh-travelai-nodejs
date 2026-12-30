const mongoose = require('mongoose');

function connectDatabase() {
    const connectionString = process.env.MONGODB_URI || 'mongodb://localhost:27017/HeThongGoiY';
    return mongoose.connect(connectionString);
}

module.exports = connectDatabase;
