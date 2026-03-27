/**
 * survey-trials.js
 *
 * Wraps existing SurveyJS JSON files as jsPsych survey trials.
 *
 * Note: jsPsychSurvey is loaded via <script> tag in index.html and
 * available as a global — do NOT import it.
 *
 * Usage:
 *   import { initSurveyTrials, makeSurveyTrial } from './src/surveys/survey-trials.js';
 *   const { preTaskSurveys, debriefTrial } = await initSurveyTrials();
 */

/**
 * Create a single jsPsych survey trial from a SurveyJS JSON object.
 *
 * @param {object} surveyJson    - Parsed SurveyJS JSON (pages/elements structure)
 * @param {string} trialPartName - Identifier written into trial data for analysis
 * @returns {object} jsPsych trial object
 */
function makeSurveyTrial(surveyJson, trialPartName) {
  return {
    type: jsPsychSurvey,
    survey_json: surveyJson,
    data: { trial_part: trialPartName },
  };
}

/**
 * Ordered list of survey files and their trial_part identifiers.
 * ORDER MATTERS — must match PsychoPy experiment flow.
 */
const SURVEY_FILES = [
  { path: 'surveys/participant_information_sheet.json', name: 'pis' },
  { path: 'surveys/consent_form.json', name: 'consent' },
  { path: 'surveys/demographics.json', name: 'demographics' },
  { path: 'surveys/peters_delusion_inventory.json', name: 'pdi' },
  { path: 'surveys/spq_bru.json', name: 'spq_bru' },
  { path: 'surveys/cardiff_anomolous_perceptual_experiences.json', name: 'cape' },
  { path: 'surveys/debrief.json', name: 'debrief' },
];

/**
 * Load all survey JSON files and build jsPsych trial objects.
 *
 * Fetches all 7 survey JSONs in parallel. If any file fails to load,
 * an error is thrown immediately — the experiment should not proceed
 * with missing surveys.
 *
 * @returns {Promise<{preTaskSurveys: object[], debriefTrial: object}>}
 *   preTaskSurveys — 6 trials in order: pis, consent, demographics, pdi, spq_bru, cape
 *   debriefTrial   — single debrief trial shown after the physics task
 */
async function initSurveyTrials() {
  const loaded = await Promise.all(
    SURVEY_FILES.map(async (s) => {
      const resp = await fetch(s.path);
      if (!resp.ok) {
        throw new Error(
          `Failed to load survey "${s.name}" from "${s.path}": HTTP ${resp.status} ${resp.statusText}`
        );
      }
      const json = await resp.json();
      return { ...s, json };
    })
  );

  const preTaskSurveys = loaded
    .filter((s) => s.name !== 'debrief')
    .map((s) => makeSurveyTrial(s.json, s.name));

  const debriefEntry = loaded.find((s) => s.name === 'debrief');
  const debriefTrial = makeSurveyTrial(debriefEntry.json, 'debrief');

  return { preTaskSurveys, debriefTrial };
}

export { initSurveyTrials, makeSurveyTrial };
