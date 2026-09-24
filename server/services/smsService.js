import AfricasTalking from 'africastalking';

// The USSD request must not wait indefinitely for the SMS provider.
const SMS_WAIT_MS = 3000;

function logSmsError(error) {
  const data = error?.response?.data;
  let message = String(
    (typeof data === 'string' ? data : data?.message || data?.error)
    || error?.message || (typeof error === 'string' ? error : 'Unknown SMS error'),
  );
  for (const secret of [process.env.AT_API_KEY, process.env.MONGODB_URI]) {
    if (secret) {
      message = message.split(secret).join('[hidden]');
      message = message.split(encodeURIComponent(secret)).join('[hidden]');
    }
  }
  message = message.replace(/(api[_-]?key\s*[=:]\s*)[^\s,;]+/gi, '$1[hidden]');
  console.error(`SMS sending failed: ${message}`);
}

export async function sendSms({ to, message } = {}) {
  let timer;
  try {
    // Preserve international simulator numbers. Only normalize a recognized
    // Nigerian local mobile number, without changing the saved phone number.
    if (typeof to !== 'string') throw new Error('A phone number is required');
    if (/^0[789]\d{9}$/.test(to)) to = `+234${to.slice(1)}`;
    if (!/^\+[1-9]\d{6,14}$/.test(to))
      throw new Error('SMS needs an international phone number (for example +234...)');
    if (typeof message !== 'string' || !message.trim())
      throw new Error('An SMS message is required');
    const apiKey = process.env.AT_API_KEY?.trim();
    if (!apiKey) throw new Error('AT_API_KEY is not configured');

    // Lazy initialization keeps missing/invalid SMS credentials from preventing
    // startup or MongoDB submissions. The SDK reads no credentials from code.
    const sms = AfricasTalking({
      username: process.env.AT_USERNAME?.trim() || 'sandbox',
      apiKey,
    }).SMS;
    const options = { to: [to], message };
    const senderId = process.env.AT_SMS_SENDER_ID?.trim();
    if (senderId) options.senderId = senderId;
    const response = await Promise.race([
      sms.send(options),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(
          'Provider response timed out; delivery is unknown. No automatic retry.',
        )), SMS_WAIT_MS);
      }),
    ]);
    const recipients = response?.SMSMessageData?.Recipients;
    if (!Array.isArray(recipients) || recipients.length !== 1
      || Number(recipients[0].statusCode) !== 101) {
      throw new Error(recipients?.[0]?.status
        || response?.SMSMessageData?.Message || 'Provider did not accept the SMS');
    }
    console.log(`SMS sent successfully to ${to} (accepted by Africa's Talking)`);
    return { success: true };
  } catch (error) {
    // Never propagate an SMS failure into the USSD/database flow. Do not log
    // SDK error objects: they can contain request headers and the API key.
    logSmsError(error);
    return { success: false };
  } finally {
    clearTimeout(timer);
  }
}
