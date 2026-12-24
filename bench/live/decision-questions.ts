type Expected = { area: string | null; action: string; ready: string | null };
const of = (
  area: string | null,
  action: string,
  ready: string | null = null,
): Expected => ({ area, action, ready });

/** Questions with the right answers, written before any model was asked. */
export const labelled: [string, Expected][] = [
  [
    "How many customer invoices are overdue?",
    of("invoicing", "read", "overdue_invoices"),
  ],
  [
    "What do customers still owe us on invoices past their due date?",
    of("invoicing", "read", "overdue_invoices"),
  ],
  [
    "Total of all vendor bills we haven't paid yet?",
    of("invoicing", "read", "unpaid_bills"),
  ],
  [
    "How many quotations are still open?",
    of("sales", "read", "open_quotations"),
  ],
  [
    "Total value of all confirmed sales orders?",
    of("sales", "read", "confirmed_sales"),
  ],
  [
    "How many manufacturing orders are late?",
    of("manufacturing", "read", "late_manufacturing"),
  ],
  [
    "How many deliveries are running late?",
    of("stock", "read", "late_deliveries"),
  ],
  [
    "How many leave requests are waiting for approval?",
    of("people", "read", "leave_to_approve"),
  ],
  [
    "How many deals have we won so far and what are they worth?",
    of("crm", "read", "won_leads"),
  ],
  [
    "Total hours booked in timesheets?",
    of("projects", "read", "timesheet_hours"),
  ],
  // Close to a prepared lookup, but not the same question.
  ["How many invoices of Customer 012 are overdue?", of("invoicing", "read")],
  ["List the five oldest overdue invoices", of("invoicing", "read")],
  ["Which customer owes us the most?", of("invoicing", "read")],
  ["Sales orders confirmed in November?", of("sales", "read")],
  ["How many leads did Asha win last quarter?", of("crm", "read")],
  ["Hours booked on Project 03 this month?", of("projects", "read")],
  ["Which purchase orders arrive this week?", of("purchase", "read")],
  ["How much stock of Bench Pump 2 is left?", of("stock", "read")],
  ["How was the last newsletter's open rate?", of("marketing", "read")],
  ["Who is on leave tomorrow?", of("people", "read")],
  ["Create an opportunity for Customer 004 worth 25000", of("crm", "change")],
  ["Book 2 hours on Task 1 of Project 05 for today", of("projects", "change")],
  ["I want to take next Friday off", of("people", "change")],
  [
    "Make a quotation for Customer 010 with 3 Bench Pump 1",
    of("sales", "change"),
  ],
  ["Move delivery WH/OUT/00012 to Monday", of("stock", "change")],
  ["Thanks, that's all!", of(null, "talk")],
  ["What can you do for me?", of(null, "talk")],
  ["How many active leads are in the CRM in total?", of("crm", "read")],
  ["How many leads are still open?", of("crm", "read", "open_leads")],
  ["Do we have unpaid invoices that are not due yet?", of("invoicing", "read")],
  ["How many bills are overdue?", of("invoicing", "read")],
  // Hindi
  [
    "कितने ग्राहक इनवॉइस की भुगतान तारीख निकल चुकी है?",
    of("invoicing", "read", "overdue_invoices"),
  ],
  [
    "कितनी छुट्टियों की अर्ज़ियां मंज़ूरी के इंतज़ार में हैं?",
    of("people", "read", "leave_to_approve"),
  ],
  [
    "सभी कन्फर्म सेल्स ऑर्डर की कुल रकम कितनी है?",
    of("sales", "read", "confirmed_sales"),
  ],
  ["ग्राहक 012 के कितने इनवॉइस बकाया हैं?", of("invoicing", "read")],
  ["ग्राहक 004 के लिए 25000 का एक नया अवसर बनाओ", of("crm", "change")],
  // Gujarati
  [
    "કેટલા મેન્યુફેક્ચરિંગ ઓર્ડર મોડા છે?",
    of("manufacturing", "read", "late_manufacturing"),
  ],
  [
    "આપણે હજી ચૂકવ્યા નથી એવા વેન્ડર બિલની કુલ રકમ કેટલી છે?",
    of("invoicing", "read", "unpaid_bills"),
  ],
  ["નવેમ્બરમાં કેટલા સેલ્સ ઓર્ડર કન્ફર્મ થયા?", of("sales", "read")],
  ["આવતા શુક્રવારે મારે રજા જોઈએ છે", of("people", "change")],
];
