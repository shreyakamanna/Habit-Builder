export const topicCatalog = {
  Mathematics: ['Permutations and Combinations', 'Quadratic Equations', 'Sequences and Series', 'Coordinate Geometry'],
  Physics: ['Motion and Forces', 'Work, Energy and Power', 'Waves', 'Electricity'],
  Chemistry: ['Atomic Structure', 'Chemical Bonding', 'States of Matter', 'Equilibrium'],
  Biology: ['Cell Structure', 'Human Physiology', 'Genetics', 'Plant Physiology'],
  Science: ['Matter and Materials', 'Motion and Force', 'Life Processes', 'Natural Resources'],
  English: ['Reading Practice', 'Writing Skills', 'Grammar Review', 'Literature'],
  'Social Science': ['History', 'Geography', 'Civics', 'Economics'],
}

export function getPlaceholderRevisionPack(subject, topic) {
  return {
    subject,
    topic,
    isPlaceholder: true,
    flashcards: Array.from({ length: 10 }, (_, index) => ({
      question: `Verified flashcard prompt ${index + 1} for ${topic} will go here.`,
      answer: 'Verified answer content will appear here when you provide the study material.',
    })),
    quiz: Array.from({ length: 5 }, (_, index) => ({
      question: `Verified quiz question ${index + 1} for ${topic} will go here.`,
      options: ['Placeholder option A', 'Placeholder option B', 'Placeholder option C', 'Placeholder option D'],
      correctIndex: null,
    })),
  }
}

export function dateKey(date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`
}

export function dateFromKey(key) {
  return new Date(`${key}T00:00:00Z`)
}
