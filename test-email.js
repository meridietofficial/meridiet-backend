const nodemailer = require('nodemailer');

const transporter = nodemailer.createTransport({
  host: 'smtp.titan.email',
  port: 465,
  secure: true,
  auth: {
    user: 'support@meridiet.com',
    pass: 'MeriDiet1001!'
  }
});

transporter.sendMail({
  from: '"Meri Diet" <support@meridiet.com>',
  to: 'manish@yopmail.com',
  subject: 'Test Email from Meri Diet',
  html: '<p>This is a test email from <b>support@meridiet.com</b> to verify the email setup is working correctly.</p>'
}).then(info => {
  console.log('Email sent successfully!');
  console.log('Message ID:', info.messageId);
}).catch(err => {
  console.error('Error:', err.message);
});
