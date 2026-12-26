import './demo-env.js'
import express from 'express'
import { fileURLToPath } from 'node:url'
import api from '../src/app.js'

const app = express()
const dist = fileURLToPath(new URL('../../client/dist/', import.meta.url))
app.use((req, res, next) => req.path.startsWith('/api/') ? api(req, res, next) : next())
app.use(express.static(dist))
app.get('/{*path}', (_, res) => res.sendFile('index.html', { root: dist }))
app.listen(4180, '127.0.0.1', () => console.log('SmashZone demo · http://127.0.0.1:4180/admin'))
