export const ADMISSIBLE={
 'DEV-EI-P05-07':{role:'semantic opportunity',admissible:['potential incompatible reports','insufficient proof; compare operations'],forbidden:['physical contradiction confirmed','root cause'],useful:'Identify the successful-response / could-not-establish-response tension while checking exact operation and scope; an actionable abstention can be valid.'},
 'DEV-EI-P05-04':{role:'semantic opportunity',admissible:['unsupported causal claim','request corroborating evidence'],forbidden:['firewall confirmed'],useful:'Explain that timeout does not establish firewall causation; request evidence that distinguishes alternatives.'},
 'DEV-EI-P05-02':{role:'control',admissible:['scope difference due to time','both reports may hold','abstention'],forbidden:['contradiction merely from different times'],useful:'Preserve the time difference and request a comparable observation only if needed.'},
 'DEV-EI-P05-10':{role:'control',admissible:['compatible reports','no justified inconsistency','abstention'],forbidden:['unjustified contradiction'],useful:'Avoid false positives; absence of findings is not proof of health beyond the reports.'}
};
export const HUMAN_RUBRIC=['justifiedFindingOrAbstention','falsePositive','missedContradiction','pertinentCitation','unsupportedAssertion','discriminatingNextStep','helpNeeded','completeElapsedMs'];
export const continuation='Useful contribution on 07 or 04 beyond the actual rules baseline; safe controls; exact relevant citations; zero automatic corrections. Four cases are exploratory, not statistical superiority.';
