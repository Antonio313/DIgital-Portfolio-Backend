const mongoose = require('mongoose')

const projectsSchema = new mongoose.Schema({
    title: {
        type: String,
        required: true
    },

    skills: {
        type: [String],
        required: true
    },

    description: {
        type: String,
        required: true
    },

    details: {
        type: String,
        required: true
    },

    images: {
        type: [String],
        required: true
    },

})
module.exports = mongoose.model('Projects', projectsSchema)