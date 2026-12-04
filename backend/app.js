/*
var express = require('express');
var path = require('path');
var cookieParser = require('cookie-parser');
var logger = require('morgan');
*/
import express from 'express';
import path from 'path';
import cookieParser from 'cookie-parser';
import logger from 'morgan';
import { fileURLToPath } from 'url';
import './config/loadEnv.js';
import cors from 'cors';
import multer from 'multer';

//var indexRouter = require('./routes/index');
//var usersRouter = require('./routes/users');
import indexRouter from './routes/index.js';
import usersRouter from './routes/users.js';
import termekekRouter from './routes/termekek.js';

var app = express();

app.use(cors({
    origin: true, // Engedélyezi minden domain számára
    credentials: true // Engedélyezi a hitelesítő adatok küldését Cookie-kel (pl. a refresh token)
}));  
app.use(logger('dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
app.use(express.static(path.join(__dirname, 'public')));

app.use('/', indexRouter);
app.use('/users', usersRouter);
app.use('/termekek', termekekRouter);

app.use((error, req, res, next) => {
    if (error instanceof multer.MulterError) {
        const messages = {
            LIMIT_FILE_SIZE: "A profilkép legfeljebb 5 MB lehet.",
            LIMIT_UNEXPECTED_FILE: "Érvénytelen fájlmező vagy túl sok feltöltött fájl.",
        };
        return res.status(400).json({
            error: messages[error.code] ?? "A fájlfeltöltés nem sikerült.",
        });
    }

    console.error("Unhandled request error:", error);
    return res.status(500).json({ error: "Internal Server Error" });
});

export default app;
