require('dotenv').config()

const express = require('express')
const cors = require('cors')//Cors allows me to send requests from different origins. (localhost:5173 to localhost:3443)
const path = require('path')
const https = require('https');
const fs = require('fs');
const mongoose = require('mongoose')
const app = express()


//MongoDB Connection
mongoose.connect(process.env.DATABASE_URL)
const db = mongoose.connection
db.on('error', (error) => console.error(error))
db.once('open', () => console.log('Connected to Database'))

//Middleware
app.use(express.json())
app.use(cors({
    origin: process.env.NODE_ENV === 'production' 
        ? 'https://reufolio.com' 
        : 'https://localhost:5173', // Adjust port for your Vite React app
    credentials: true
}))

//Routes
const projectsRouter = require('./routes/projects')
app.use('/projects', projectsRouter)
app.use('/uploads', express.static(path.join(__dirname, 'uploads')))

const loginRoutes = require("./routes/login")
app.use("/login", loginRoutes)

// Generate self-signed certificate for development
const generateCertificate = () => {
    const certDir = path.join(__dirname, 'certificates');
    
    // Create certificates directory if it doesn't exist
    if (!fs.existsSync(certDir)) {
        fs.mkdirSync(certDir, { recursive: true });
    }

    const selfsigned = require('selfsigned');
    const attrs = [{ name: 'commonName', value: 'localhost' }];
    const pems = selfsigned.generate(attrs, {
        algorithm: 'sha256',
        days: 365,
        keySize: 2048,
        extensions: [{
            name: 'basicConstraints',
            cA: true
        }]
    });

    // Write certificate and key to files
    fs.writeFileSync(path.join(certDir, 'key.pem'), pems.private);
    fs.writeFileSync(path.join(certDir, 'cert.pem'), pems.cert);
    
    console.log('Development certificates generated');
    
    return {
        key: pems.private,
        cert: pems.cert
    };
};

// Server configuration
const isDevelopment = process.env.NODE_ENV !== 'production';
let httpsOptions;

if (isDevelopment) {

    // First, install the required package
    try {
        require('selfsigned');
    } catch (e) {
        console.error('Please install selfsigned package: npm install selfsigned');
        process.exit(1);
    }
    
    const certDir = path.join(__dirname, 'certificates');
    const keyPath = path.join(certDir, 'key.pem');
    const certPath = path.join(certDir, 'cert.pem');

    try {
        // Try to read existing certificates
        httpsOptions = {
            key: fs.readFileSync(keyPath),
            cert: fs.readFileSync(certPath)
        };
    } catch (error) {
        // Generate new certificates if they don't exist
        console.log('Generating new certificates...');
        httpsOptions = generateCertificate();
    }
    // Create HTTPS server
    const httpsPort = process.env.HTTPS_PORT || 443; // Using 3443 instead of 443 to avoid permission issues
    https.createServer(httpsOptions, app).listen(httpsPort, () => {
        console.log(`HTTPS Development Server running on port ${httpsPort}`);
    });
        

} else {
    // Production: HTTP server (HTTPS will be handled by reverse proxy)
    const httpPort = process.env.PORT || 3000;
    app.listen(httpPort, () => {
        console.log(`HTTP Production Server Started on port ${httpPort}`);
    });
    
    
}

// Error handling
app.use((err, req, res, next) => {
    console.error(err.stack);
    res.status(500).json({ message: 'Something broke!' });
});