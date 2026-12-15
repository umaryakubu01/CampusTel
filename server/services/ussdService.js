import { continueSession, endSession } from "../utils/ussdResponse.js";
import Announcement from "../models/Announcement.js";
import Opportunity from "../models/Opportunity.js";
import Information from "../models/Information.js";
import IncidentReport from "../models/IncidentReport.js";
import SupportRequest from "../models/SupportRequest.js";
import { sendSms } from "./smsService.js";
import {
  studentAcademicContext,
  studentAcademicScreen,
} from "./studentAcademicService.js";
import {
  generateIncidentReference,
  generateSupportTicket,
} from "../utils/referenceGenerator.js";

const invalidOption = endSession(
  "Invalid option.\n\nPlease dial CampusTel again.",
);

// Menu content is loaded from MongoDB; these are the navigation screens.
// Each key is a selection path: English (1) -> Campus Updates (1), for example.
const screens = {
  "": continueSession(
    "Welcome to CampusTel\n\nChoose Language:\n\n1. English\n2. Hausa",
  ),
  1: continueSession(
    "CampusTel\n\n1. Campus Updates\n2. Academic Information\n3. Emergency Services\n4. Student Support\n5. Opportunities\n6. Help",
  ),
  "1*1": continueSession(
    "Campus Updates\n\n1. Academic Notices\n2. Exam Updates\n3. Registration Updates\n4. Campus Events\n5. General Announcements",
  ),

  "1*2": continueSession(
    "Academic Information\n\n1. Exam Timetable\n2. Academic Calendar\n3. Registration Guide\n4. Department Contacts\n0. Back",
  ),

  "1*3": continueSession(
    "Emergency Services\n\n1. Campus Security\n2. Medical Emergency\n3. Report an Incident\n4. Emergency Contacts\n0. Back",
  ),
  "1*3*3": continueSession(
    "Report Incident\n\n1. Theft\n2. Harassment\n3. Accident\n4. Security Threat\n5. Other",
  ),
  "1*3*4": continueSession(
    "Emergency Contacts\n\n1. Campus Security\n2. Medical Centre\n3. Student Affairs\n0. Back",
  ),

  "1*4": continueSession(
    "Student Support\n\n1. Registration Help\n2. School Portal Help\n3. Payment Help\n4. Hostel Information\n5. Student Affairs\n6. Submit Support Request\n0. Back",
  ),
  "1*4*6": continueSession(
    "What do you need help with?\n\n1. Registration\n2. School Portal\n3. Payment\n4. Hostel\n5. Other\n0. Back",
  ),

  "1*5": continueSession(
    "Opportunities\n\n1. Scholarships\n2. Internships\n3. Tech Programs\n4. Competitions\n5. Training",
  ),

  "1*6": continueSession(
    "CampusTel Help\n\n1. How CampusTel Works\n2. Contact Support\n3. Change Language\n4. About CampusTel\n0. Back",
  ),
  "1*6*2": continueSession(
    "Contact Support\n\n1. Submit Support Request\n2. View Support Contact\n0. Back",
  ),
  2: continueSession(
    "Barka da zuwa CampusTel\n\n1. Labaran Makaranta\n2. Bayanan Karatu\n3. Taimakon Gaggawa\n4. Taimakon Dalibai\n5. Dama\n6. Taimako",
  ),
};

const informationPaths = {
  "1*2*2": "academic_calendar",
  "1*2*3": "registration_guide",
  "1*3*1": "security_contact",
  "1*3*2": "medical_contact",
  "1*3*4*1": "security_contact",
  "1*3*4*2": "medical_contact",
  "1*3*4*3": "student_affairs",
  "1*4*1": "registration_guide",
  "1*4*2": "portal_help",
  "1*4*3": "payment_help",
  "1*4*4": "hostel_information",
  "1*4*5": "student_affairs",
  "1*6*1": "how_it_works",
  "1*6*2*2": "portal_help",
  "1*6*4": "about_campustel",
};

// Basic Hausa navigation shares the same records and submission handlers.
// Stored content is displayed as written, without attempting machine translation.
const hausaMenus = {
  "1*1":
    "Labaran Makaranta\n\n1. Sanarwar Karatu\n2. Jarabawa\n3. Rajista\n4. Taron Makaranta\n5. Sauran Labarai\n0. Koma",
  "1*2":
    "Bayanan Karatu\n\n1. Jadawalin Jarabawa\n2. Kalandar Karatu\n3. Hanyar Rajista\n4. Lambobin Tuntubar Sashe\n0. Koma",
  "1*3":
    "Taimakon Gaggawa\n\n1. Tsaron Makaranta\n2. Taimakon Lafiya\n3. Kai Rahoton Matsala\n4. Lambobin Gaggawa\n0. Koma",
  "1*3*3":
    "Kai Rahoton Matsala\n\n1. Sata\n2. Cin Zarafi\n3. Hatsari\n4. Barazanar Tsaro\n5. Sauran Matsaloli\n0. Koma",
  "1*3*4":
    "Lambobin Gaggawa\n\n1. Tsaron Makaranta\n2. Cibiyar Lafiya\n3. Harkokin Dalibai\n0. Koma",
  "1*4":
    "Taimakon Dalibai\n\n1. Rajista\n2. Portal\n3. Biyan Kudi\n4. Masauki\n5. Harkokin Dalibai\n6. Nemi Taimako\n0. Koma",
  "1*4*6":
    "Wane taimako kake bukata?\n\n1. Rajista\n2. Portal\n3. Biyan Kudi\n4. Masauki\n5. Sauran Matsaloli\n0. Koma",
  "1*5":
    "Dama\n\n1. Tallafin Karatu\n2. Koyon Aiki\n3. Fasaha\n4. Gasa\n5. Horo\n0. Koma",
  "1*6":
    "Taimako\n\n1. Yadda Yake Aiki\n2. Tuntubi Taimako\n3. Sauya Harshe\n4. Game da CampusTel\n0. Koma",
  "1*6*2": "Tuntubi Taimako\n\n1. Nemi Taimako\n2. Bayanan Tuntuba\n0. Koma",
};

const incidentTypes = {
  1: "Theft",
  2: "Harassment",
  3: "Accident",
  4: "Security Threat",
  5: "Other",
};

const locations = {
  1: "Hostel",
  2: "Lecture Area",
  3: "Library",
  4: "School Gate",
  5: "Other",
};

const hostelTypes = { 1: "Male Hostel", 2: "Female Hostel" };
const hostelBlocks = { 1: "Block A", 2: "Block B", 3: "Block C" };

function isIncidentBack(choices, selection) {
  if (choices.slice(0, 3).join("*") !== "1*3*3") return false;
  if (choices.length === 4) return selection === "6";
  if (choices[4] === "1") {
    if (choices.length === 5) return selection === "3";
    if (choices.length === 6) return selection === "4";
    if (choices.length === 7) return selection === "3";
  } else if (choices.length === 5) {
    return selection === "3";
  }
  return false;
}

async function getIncidentResponse(choices, phoneNumber, isFinalSelection) {
  if (!Object.hasOwn(incidentTypes, choices[3])) return invalidOption;
  const type = incidentTypes[choices[3]];

  if (choices.length === 4) {
    return continueSession(
      "Where did it happen?\n\n1. Hostel\n2. Lecture Area\n3. Library\n4. School Gate\n5. Other\n6. Back",
    );
  }

  if (!Object.hasOwn(locations, choices[4])) return invalidOption;
  let location = locations[choices[4]];
  let confirmationLength = 5;
  if (choices[4] === "1") {
    if (choices.length === 5) {
      return continueSession(
        "Select Hostel Type\n\n1. Male Hostel\n2. Female Hostel\n3. Back",
      );
    }
    if (!Object.hasOwn(hostelTypes, choices[5])) return invalidOption;
    if (choices.length === 6) {
      return continueSession(
        "Select Block\n\n1. Block A\n2. Block B\n3. Block C\n4. Back",
      );
    }
    if (!Object.hasOwn(hostelBlocks, choices[6])) return invalidOption;
    location = `${hostelTypes[choices[5]]} - ${hostelBlocks[choices[6]]}`;
    confirmationLength = 7;
  }

  if (choices.length === confirmationLength) {
    return continueSession(
      `Confirm Incident\n\nType: ${type}\nLocation: ${location}\n\n1. Submit\n2. Cancel\n3. Back`,
    );
  }

  if (
    choices.length === confirmationLength + 1 &&
    choices[confirmationLength] === "1"
  ) {
    // Replaying an old Submit must not save a report (e.g. Submit followed by 0).
    if (!isFinalSelection) return endSession("Session finished.");
    if (!validPhoneNumber(phoneNumber))
      return endSession(
        "A valid phone number is required to submit a report. Please dial CampusTel again.",
      );
    const report = await saveIncident(type, location, phoneNumber);
    await sendSms({
      to: phoneNumber,
      message: `CampusTel: Your incident report was received successfully.\nReference: ${report.reference}\nStatus: Pending.\nKeep this reference for follow-up.`,
    });
    return endSession(
      `Report received.\n\nReference: ${report.reference}\n\nYou will receive an update later.`,
    );
  }
  if (
    choices.length === confirmationLength + 1 &&
    choices[confirmationLength] === "2"
  ) {
    return endSession("Incident report cancelled.");
  }
  return invalidOption;
}

async function getEnglishScreen(
  choices,
  phoneNumber,
  isFinalSelection,
  context,
) {
  const path = choices.join("*");
  if (
    choices[0] === "1" &&
    choices[1] === "2" &&
    ["1", "4"].includes(choices[2])
  )
    return studentAcademicScreen(
      choices,
      phoneNumber,
      isFinalSelection,
      context,
    );
  const parentPath = choices.slice(0, -1).join("*");
  const informationPath = Object.hasOwn(informationPaths, path)
    ? path
    : parentPath;
  if (Object.hasOwn(informationPaths, informationPath)) {
    return getInformationResponse(
      informationPaths[informationPath],
      path === informationPath ? undefined : choices.at(-1),
      phoneNumber,
      isFinalSelection,
    );
  }
  if (
    choices[0] === "1" &&
    choices[1] === "1" &&
    choices.length >= 3 &&
    Object.hasOwn(announcementCategories, choices[2])
  ) {
    return getAnnouncementResponse(choices, phoneNumber, isFinalSelection);
  }
  if (
    choices[0] === "1" &&
    choices[1] === "5" &&
    Object.hasOwn(opportunityCategories, choices[2])
  ) {
    return getOpportunityResponse(choices, phoneNumber, isFinalSelection);
  }
  if (Object.hasOwn(screens, path)) return screens[path];

  if (path.startsWith("1*3*3*"))
    return getIncidentResponse(choices, phoneNumber, isFinalSelection);

  if (
    choices.length === 4 &&
    choices.slice(0, 3).join("*") === "1*4*6" &&
    ["1", "2", "3", "4", "5"].includes(choices[3])
  ) {
    if (!isFinalSelection) return endSession("Session finished.");
    if (!validPhoneNumber(phoneNumber))
      return endSession(
        "A valid phone number is required to submit a request. Please dial CampusTel again.",
      );
    const request = await saveSupportRequest(
      supportTopics[choices[3]],
      phoneNumber,
    );
    await sendSms({
      to: phoneNumber,
      message: `CampusTel: Your support request has been received.\nTicket: ${request.ticket}\nStatus: Open.\nKeep this ticket for follow-up.`,
    });
    return endSession(
      `Support request received.\n\nTicket: ${request.ticket}\n\nWe will update you when the request is reviewed.`,
    );
  }

  return invalidOption;
}

async function getScreen(choices, phoneNumber, isFinalSelection, context) {
  if (choices.length === 1 && choices[0] === "2") return screens[2];
  const hausa = choices[0] === "2";
  let route = hausa ? ["1", ...choices.slice(1)] : choices;
  // Render the existing support flow here, but retain actual history for Back.
  if (route.slice(0, 4).join("*") === "1*6*2*1") {
    route = ["1", "4", "6", ...route.slice(4)];
  }
  if (hausa && Object.hasOwn(hausaMenus, route.join("*"))) {
    return continueSession(hausaMenus[route.join("*")]);
  }
  const response = await getEnglishScreen(
    route,
    phoneNumber,
    isFinalSelection,
    { ...context, language: hausa ? "ha" : "en" },
  );
  if (!hausa) return response;
  if (response === invalidOption)
    return endSession("Zabin bai dace ba. Sake kiran CampusTel.");
  if (
    /^END (Information is currently unavailable|No .* available right now)/.test(
      response,
    )
  )
    return endSession("Babu wannan bayani a yanzu. A sake gwadawa anjima.");
  return response
    .replace("1. Send full details by SMS", "1. Aika cikakken bayani ta SMS")
    .replace("0. Back", "0. Koma");
}

export async function getUssdResponse(text, phoneNumber, sessionId) {
  if (typeof text !== "string") return invalidOption;
  if (text === "") return screens[""];
  if (text.split("*").some((selection) => selection === ""))
    return invalidOption;
  const context = studentAcademicContext(sessionId, phoneNumber, text);

  // Replay the full input history. Back removes one selection; the academic
  // helper keeps only a short-lived provider-session code and SMS dedup state.
  const choices = [];
  let response = screens[""];

  const selections = text.split("*");
  for (const [index, selection] of selections.entries()) {
    // A student cannot continue after an END screen or an invalid selection.
    if (response.startsWith("END ")) return invalidOption;
    const navigationChoices =
      choices[0] === "2" ? ["1", ...choices.slice(1)] : choices;
    const path = navigationChoices.join("*");

    if (
      (selection === "0" && choices.length > 0) ||
      isIncidentBack(navigationChoices, selection)
    ) {
      choices.pop();
    } else if (path === "1*1*1" && selection === "2") {
      choices.pop(); // Academic Notices also labels option 2 as Back.
    } else if (
      choices.length === 3 &&
      path.startsWith("1*5*") &&
      selection === "2"
    ) {
      choices.pop(); // Every opportunity category now offers 2. Back.
    } else if (path === "1*6" && selection === "3") {
      choices.length = 0; // Change Language returns to the first screen.
    } else {
      choices.push(selection);
    }
    response = await getScreen(
      choices,
      phoneNumber,
      index === selections.length - 1,
      context,
    );
  }
  return response;
}

const announcementCategories = {
  1: ["academic", "academic notices"],
  2: ["exam", "exam updates"],
  3: ["registration", "registration updates"],
  4: ["event", "campus events"],
  5: ["general", "general announcements"],
};

const opportunityCategories = {
  1: ["scholarship", "Scholarships"],
  2: ["internship", "Internships"],
  3: ["tech", "Tech Programs"],
  4: ["competition", "Competitions"],
  5: ["training", "Training"],
};

const supportTopics = {
  1: "Registration",
  2: "School Portal",
  3: "Payment",
  4: "Hostel",
  5: "Other",
};

function shortText(value, limit) {
  const text = value.replace(/\s+/g, " ").trim();
  return text.length <= limit ? text : `${text.slice(0, limit - 3)}...`;
}

async function getInformationResponse(
  category,
  selection,
  phoneNumber,
  isFinalSelection,
) {
  if (selection !== undefined && selection !== "1") return invalidOption;
  const record = await Information.findOne({ category, isActive: true })
    .sort({ createdAt: -1, _id: -1 })
    .lean();
  if (!record)
    return endSession(
      "Information is currently unavailable. Please try again later.",
    );

  const fullText = `${record.title}\n\n${record.content}`;
  const long = fullText.replace(/\s+/g, " ").trim().length > 140;
  if (selection === "1") {
    if (!long) return invalidOption;
    return sendDetailsSms(
      phoneNumber,
      `CampusTel:\n${record.title}\n${record.content}`,
      isFinalSelection,
    );
  }
  if (long) {
    return continueSession(
      `${shortText(record.title, 35)}\n\n${shortText(record.content, 65)}\n\n1. Send full details by SMS\n0. Back`,
    );
  }
  return continueSession(`${fullText}\n\n0. Back`);
}

async function sendDetailsSms(phoneNumber, message, isFinalSelection) {
  // History replay must never repeat an SMS action.
  if (!isFinalSelection) return endSession("Session finished.");
  const result = await sendSms({ to: phoneNumber, message });
  return endSession(
    result.success
      ? "Details accepted for SMS delivery."
      : "Sorry, SMS could not be confirmed. Please try again later.",
  );
}

async function getAnnouncementResponse(choices, phoneNumber, isFinalSelection) {
  if (choices.length !== 3 && !(choices.length === 4 && choices[3] === "1"))
    return invalidOption;
  const selection = choices[2];
  const [category, label] = announcementCategories[selection];
  const announcement = await Announcement.findOne({ category, isActive: true })
    .sort({ createdAt: -1, _id: -1 })
    .lean();
  if (!announcement) return endSession(`No ${label} available right now.`);

  const title = shortText(announcement.title, 40);
  const body = shortText(announcement.message, selection === "1" ? 75 : 110);
  const shortened =
    title !== announcement.title.replace(/\s+/g, " ").trim() ||
    body !== announcement.message.replace(/\s+/g, " ").trim();
  const offersSms = selection === "1" || shortened;
  if (choices.length === 4) {
    if (!offersSms) return invalidOption;
    return sendDetailsSms(
      phoneNumber,
      `CampusTel Update:\n${announcement.title}\n${announcement.message}`,
      isFinalSelection,
    );
  }
  const message = `${title}\n\n${body}`;
  if (selection === "1")
    return continueSession(`${message}\n\n1. Send details by SMS\n2. Back`);
  if (offersSms)
    return continueSession(
      `${title}\n\n${shortText(announcement.message, 75)}\n\n1. Send details by SMS\n0. Back`,
    );
  return endSession(message);
}

async function getOpportunityResponse(choices, phoneNumber, isFinalSelection) {
  if (
    choices.length !== 3 &&
    !(choices.length === 4 && choices[3] === "1") &&
    !(choices.length === 5 && choices[3] === "1" && choices[4] === "1")
  )
    return invalidOption;
  const [type, label] = opportunityCategories[choices[2]];
  const opportunity = await Opportunity.findOne({ type, isActive: true })
    .sort({ createdAt: -1, _id: -1 })
    .lean();
  if (!opportunity)
    return endSession(`No ${label.toLowerCase()} available right now.`);

  const title = shortText(opportunity.title, 45);
  const description = shortText(opportunity.description, 105);
  const shortened =
    title !== opportunity.title.replace(/\s+/g, " ").trim() ||
    description !== opportunity.description.replace(/\s+/g, " ").trim();
  if (choices.length === 5) {
    if (!shortened) return invalidOption;
    const deadline = new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(opportunity.deadline);
    return sendDetailsSms(
      phoneNumber,
      `CampusTel Opportunity:\n${shortText(opportunity.title, 60)}\nDeadline: ${deadline}.\n${shortText(opportunity.description, 160)}`,
      isFinalSelection,
    );
  }
  if (choices.length === 4) {
    if (shortened) {
      // Leave room for the SMS and Back options on the USSD screen.
      return continueSession(
        `${title}\n\n${shortText(opportunity.description, 75)}\n\n1. Send details by SMS\n0. Back`,
      );
    }
    return endSession(`${title}\n\n${description}`);
  }
  const deadline = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(opportunity.deadline);
  return continueSession(
    `${label}\n\n${title}\n\nDeadline: ${deadline}\n\n1. More Details\n2. Back`,
  );
}

function validPhoneNumber(phoneNumber) {
  return (
    typeof phoneNumber === "string" && /^\+?[0-9]{7,15}$/.test(phoneNumber)
  );
}

async function saveIncident(incidentType, location, phoneNumber) {
  // The unique index prevents duplicates; retry the very unlikely random collision.
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await IncidentReport.create({
        reference: generateIncidentReference(),
        phoneNumber,
        incidentType,
        location,
      });
    } catch (error) {
      if (error.code !== 11000 || !error.keyPattern?.reference || attempt === 2)
        throw error;
    }
  }
}

async function saveSupportRequest(topic, phoneNumber) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await SupportRequest.create({
        ticket: generateSupportTicket(),
        phoneNumber,
        topic,
      });
    } catch (error) {
      if (error.code !== 11000 || !error.keyPattern?.ticket || attempt === 2)
        throw error;
    }
  }
}
