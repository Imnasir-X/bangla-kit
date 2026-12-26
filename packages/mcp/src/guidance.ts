/** Told to the assistant when it connects. Kept short, because it is in every chat. */
export function instructions(has: (tool: string) => boolean): string {
  const when: [string, string][] = [
    [
      "to_taka",
      "Amounts in Bangla words, or lakh and crore: to_taka, to_words, parse_amount, verify_amount.",
    ],
    [
      "check_exam_answers",
      "Marking short answers against a key, or comparing two results: check_exam_answers. Whether a reaction is balanced: check_reaction.",
    ],
    ["check_answer", "Before you send a Bangla answer with figures to a customer: check_answer."],
    [
      "bangla_date",
      "Bangla calendar dates and exact ages: bangla_date, from_bangla_date, exact_age.",
    ],
    ["sms_info", "SMS length and cost: sms_info for one message, check_sms_campaign for a list."],
    [
      "read_customer_messages",
      "Many customer messages at once: read_customer_messages counts them.",
    ],
    ["bijoy_to_unicode", "Bangla that looks like Latin gibberish is Bijoy: bijoy_to_unicode."],
    ["read_spoken_bangla", "Bangla that a person said: read_spoken_bangla."],
    [
      "bd_phone",
      "Bangladeshi phone numbers, IDs, districts: bd_phone, validate_bd_id, bd_district.",
    ],
  ];
  const rules: [string, string][] = [
    ["parse_amount", "Copy amounts exactly as the tool gives them. Do not round or retype them."],
    [
      "read_spoken_bangla",
      "When a result has sure: false, ask the person and offer what is in others.",
    ],
    ["match_names", "Matching names are never proof that two records are one person."],
    [
      "bijoy_to_unicode",
      "Bijoy conversion is in beta. Ask the person to compare it with the original.",
    ],
  ];
  const lines = (list: [string, string][]): string =>
    list
      .filter(([tool]) => has(tool))
      .map(([, line]) => `- ${line}`)
      .join("\n");
  const parts = [
    "Exact tools for Bangla and Bangladesh. Language models often get Bangla number words, the Bangla calendar, SMS cost and old Bijoy text wrong, so call a tool instead of answering from memory.",
  ];
  if (lines(when)) parts.push(`When to use what:\n${lines(when)}`);
  if (lines(rules)) parts.push(`Rules:\n${lines(rules)}`);
  return parts.join("\n\n");
}
