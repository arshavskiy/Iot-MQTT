const { SerialPort } = require('serialport');


const BAUD_RATE = 921600;

async function main() {
  const ports = await SerialPort.list();
  if (ports.length === 0) {
    console.log('No serial ports found.');
    return;
  }

  const foundP = ports.filter(p => p.manufacturer.includes("Silicon")).pop();

  console.log(`\nPort: ${foundP.path}`);
  console.log(`Manufacturer: ${foundP.manufacturer || 'N/A'}`);
  console.log(`Serial Number: ${foundP.serialNumber || 'N/A'}`);
  console.log(`Vendor ID: ${foundP.vendorId || 'N/A'}`);
  console.log(`Product ID: ${foundP.productId || 'N/A'}`);

  const portC = new SerialPort({
    path: foundP.path,
    baudRate: BAUD_RATE,

    autoOpen: false,
  });

  portC.open(err => {
    if (err) {
      return console.error(`❌ Error opening ${foundP.path}:`, err.message);
    }
    console.log(`✅ Connected to ${foundP.path}`);
  });

  // Listen for incoming data
  portC.on('data', data => {
    // console.log(`📥 Data from ${port.path}:`, data.toString());
    console.log(`📥 Data from ${foundP.path}:`, data.toString('utf8'));
  });

  // Handle errors
  portC.on('error', err => {
    console.error(`⚠️ Serial port error on ${foundP.path}:`, err.message);
  });

}



main()