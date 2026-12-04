import seguidores from './_seguidores.js'
import stories from './_stories.js'

export default function handler(req, res) {
  const tipo = req.query?.tipo
  if (tipo === 'seguidores') return seguidores(req, res)
  if (tipo === 'stories') return stories(req, res)
  return res.status(400).json({ error: 'tipo deve ser seguidores ou stories' })
}
