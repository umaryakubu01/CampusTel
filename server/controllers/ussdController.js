import { getUssdResponse } from '../services/ussdService.js';
import { endSession } from '../utils/ussdResponse.js';
import { logError } from '../utils/logError.js';

export async function handleUssd(req, res) {
  // Keep Africa's Talking's request format; only text and phoneNumber are needed.
  const { sessionId, phoneNumber, serviceCode, text = '' } = req.body || {};
  try {
    const response = await getUssdResponse(text, phoneNumber, sessionId);
    res.type('text/plain').send(response);
  } catch (error) {
    logError('CampusTel USSD request failed', error);
    res.type('text/plain').send(endSession(
      'Sorry, CampusTel is temporarily unavailable. Please try again later.',
    ));
  }
}
