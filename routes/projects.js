const express = require('express')
const router = express.Router()
const Projects = require('../models/projects')
const multer = require('multer')
const path = require ('path')
const fs = require('fs').promises
const { S3Client, DeleteObjectsCommand, PutObjectCommand  } = require('@aws-sdk/client-s3');
const multerS3 = require('multer-s3')



// Configure AWS SDK v3
const s3Client = new S3Client({
    region: process.env.AWS_REGION,
    credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY
    }
});

// Helper function to extract image URLs
const getS3Url = (key) => 
    `https://${process.env.S3_BUCKET_NAME}.s3.${process.env.AWS_REGION}.amazonaws.com/${key}`;

//const s3 = new AWS.S3();

/*
//This is using multer to set up the images directory 
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        // Ensure uploads directory exists
        const dir = './uploads';
        fs.mkdir(dir, { recursive: true })
            .then(() => cb(null, dir))
            .catch(err => cb(err));
    },
    filename: (req, file, cb) => {
        // Add random string to prevent filename collisions
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, uniqueSuffix + path.extname(file.originalname));
    }
});


//This is a filter that only accepts images in the multer
const fileFilter = (req, file, cb) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/jpg'];
    const maxSize = 10 * 1024 * 1024; // 5MB limit per file

    if (!allowedTypes.includes(file.mimetype)) {
        cb(new Error('Invalid file type. Only JPEG, PNG and JPG are allowed'), false);
        return;
    }

    if (file.size > maxSize) {
        cb(new Error('File size too large. Maximum size is 5MB'), false);
        return;
    }

    cb(null, true);
};
*/

//Initializing the multer middeware for the uploading and uploading directly to S3
const upload = multer({
    storage: multerS3({
        s3: s3Client,
        bucket: process.env.S3_BUCKET_NAME,
        metadata: (req, file, cb) => {
            cb(null, { fieldName: file.fieldname });
        },
        key: (req, file, cb) => {
            const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
            cb(null, uniqueSuffix + path.extname(file.originalname));
        }
    }),
    fileFilter: (req, file, cb) => {
        const allowedTypes = ['image/jpeg', 'image/png', 'image/jpg'];
        if (!allowedTypes.includes(file.mimetype)) {
            cb(new Error('Invalid file type. Only JPEG, PNG, and JPG are allowed'), false);
        } else {
            cb(null, true);
        }
    },
    limits: { fileSize: 10 * 1024 * 1024 }
});

// Middleware to handle multer errors
const handleMulterError = (err, req, res, next) => {
    if (err instanceof multer.MulterError) {
        return res.status(400).json({ message: err.message });
    }
    next(err);
};




//This is called a middleware. it basically just acts as the middle function that 
//another function has to get through before continuing its action. We can use it 
//to verify that something exists in the database before actually moving forward

async function getProjects(req, res, next){
    let projects
    try{
        projects = await Projects.findById(req.params.id)

        if (projects == null){
            return res.status(404).json({message: 'Project does not exist'})
        }

    }catch(err){
        return res.status(500).json({message: err.message})
    }
    res.projects = projects
    next()
}

//Getting all Projects
router.get('/', async(req, res) =>{
    try{
        const projects = await Projects.find()
        res.json(projects)
    }catch (err){
        res.status(500).json({message: err.message})
    }
})


//Getting one Project
router.get('/:id', getProjects, (req, res) =>{
    res.json(res.projects)
})

/*
const baseUrl = process.env.NODE_ENV === 'production' 
    ? 'https://reufolio.com'  // Update with your production domain
    : 'https://localhost:3443';  // Development base URL with HTTPS
*/

// Creating a Project with better error handling
router.post('/', upload.array('images', 20), async (req, res) => {
    try {
        // Verify files were uploaded
        if (!req.files || req.files.length === 0) {
            return res.status(400).json({ message: 'No images uploaded' });
        }

        // Get URLs of uploaded files
        const imageUrls = req.files.map(file => getS3Url(file.key));

        const project = new Projects({
            title: req.body.title,
            skills: req.body.skills,
            description: req.body.description,
            details: req.body.details,
            images: imageUrls
        });

        const newProject = await project.save();
        res.status(201).json(newProject);
    } catch (error) {
        // If there's an error, we should clean up any uploaded files
        if (req.files) {
            const deleteParams = {
                Bucket: process.env.S3_BUCKET_NAME,
                Delete: { 
                    Objects: req.files.map(file => ({ 
                        Key: file.key 
                    }))
                }
            };
            try {
                await s3Client.send(new DeleteObjectsCommand(deleteParams));
            } catch (deleteError) {
                console.error('Error cleaning up S3 files:', deleteError);
            }
        }
        res.status(500).json({ message: error.message });
    }
});

// Updating a Project with better error handling
router.patch('/:id', getProjects, upload.array('images', 20), async (req, res) => {
    try {
        // Update text fields if provided
        if (req.body.title) res.projects.title = req.body.title;
        if (req.body.skills) res.projects.skills = req.body.skills;
        if (req.body.description) res.projects.description = req.body.description;
        if (req.body.details) res.projects.details = req.body.details;

        // Handle image updates
        if (req.files && req.files.length > 0) {
            // If there's a request to delete specific images
            if (req.body.imagesToDelete) {
                const imagesToDelete = Array.isArray(req.body.imagesToDelete) 
                    ? req.body.imagesToDelete 
                    : [req.body.imagesToDelete];

                // Delete specified images from S3
                const deleteParams = {
                    Bucket: process.env.S3_BUCKET_NAME,
                    Delete: { 
                        Objects: imagesToDelete.map(url => ({ 
                            Key: url.split('/').pop() 
                        }))
                    }
                };
                await s3Client.send(new DeleteObjectsCommand(deleteParams));

                // Remove deleted image URLs from the project
                res.projects.images = res.projects.images.filter(
                    url => !imagesToDelete.includes(url)
                );
            }

            // Add new image URLs
            const newImageUrls = req.files.map(file => getS3Url(file.key));
            res.projects.images.push(...newImageUrls);
        }

        const updatedProject = await res.projects.save();
        res.json(updatedProject);
    } catch (error) {
        // Clean up any newly uploaded files if there's an error
        if (req.files) {
            const deleteParams = {
                Bucket: process.env.S3_BUCKET_NAME,
                Delete: { 
                    Objects: req.files.map(file => ({ 
                        Key: file.key 
                    }))
                }
            };
            try {
                await s3Client.send(new DeleteObjectsCommand(deleteParams));
            } catch (deleteError) {
                console.error('Error cleaning up S3 files:', deleteError);
            }
        }
        res.status(500).json({ message: error.message });
    }
});

//Deleting a Project
router.delete('/:id', getProjects, async (req, res) => {
    try {
        // Delete images from S3
        const deleteParams = {
            Bucket: process.env.S3_BUCKET_NAME,
            Delete: { 
                Objects: res.projects.images.map(url => ({ 
                    Key: url.split('/').pop() 
                }))
            }
        };
        
        await s3Client.send(new DeleteObjectsCommand(deleteParams));

        // Delete project from database
        await res.projects.deleteOne();
        res.json({ message: 'Project removed' });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});


 
module.exports = router