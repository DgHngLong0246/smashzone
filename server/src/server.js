import app from './app.js'

const port = Number(process.env.PORT || 4000)
app.listen(port, error => {
  if (error) {
    console.error(`Không thể khởi động SmashZone API trên cổng ${port}: ${error.message}`)
    process.exitCode = 1
    return
  }
  console.log(`SmashZone API listening on port ${port}`)
})
