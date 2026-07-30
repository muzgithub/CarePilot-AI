/**
 * Browser Speech Synthesis + Speech Recognition helpers.
 */

export function isSpeechSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined'
}

export function isSpeechRecognitionSupported() {
  if (typeof window === 'undefined') return false
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition)
}

/**
 * Capture speech-to-text once (or until silence). Resolves with transcript string.
 * @param {{ lang?: string, interim?: (text: string) => void, continuous?: boolean }} [opts]
 */
export function listenOnce(opts = {}) {
  return new Promise((resolve, reject) => {
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!Recognition) {
      reject(new Error('Speech recognition is not supported in this browser. Try Chrome.'))
      return
    }

    const recognition = new Recognition()
    recognition.lang = opts.lang || 'en-IN'
    recognition.interimResults = true
    recognition.continuous = Boolean(opts.continuous)
    recognition.maxAlternatives = 1

    let finalText = ''
    let settled = false

    recognition.onresult = (event) => {
      let interim = ''
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const piece = event.results[i][0]?.transcript || ''
        if (event.results[i].isFinal) {
          finalText = `${finalText} ${piece}`.trim()
        } else {
          interim += piece
        }
      }
      opts.interim?.([finalText, interim].filter(Boolean).join(' ').trim())
    }

    recognition.onerror = (event) => {
      if (settled) return
      settled = true
      const err = event?.error || 'speech_recognition_failed'
      if (err === 'aborted' || err === 'no-speech') {
        resolve(finalText.trim())
        return
      }
      reject(new Error(err))
    }

    recognition.onend = () => {
      if (settled) return
      settled = true
      resolve(finalText.trim())
    }

    try {
      recognition.start()
    } catch (err) {
      reject(err instanceof Error ? err : new Error('Could not start microphone'))
    }
  })
}

export function stopSpeaking() {
  if (!isSpeechSupported()) return
  window.speechSynthesis.cancel()
}

/**
 * Speak plain text. Resolves when finished or cancelled.
 * @param {string} text
 * @param {{ rate?: number, pitch?: number, lang?: string, onStart?: () => void, onEnd?: () => void, onError?: (err: unknown) => void }} [opts]
 */
export function speakText(text, opts = {}) {
  return new Promise((resolve, reject) => {
    if (!isSpeechSupported()) {
      reject(new Error('Speech synthesis is not supported in this browser.'))
      return
    }

    const trimmed = String(text || '').trim()
    if (!trimmed) {
      reject(new Error('Nothing to read aloud.'))
      return
    }

    stopSpeaking()

    const utterance = new SpeechSynthesisUtterance(trimmed)
    utterance.rate = opts.rate ?? 0.95
    utterance.pitch = opts.pitch ?? 1
    utterance.lang = opts.lang ?? 'en-IN'

    const voices = window.speechSynthesis.getVoices()
    const preferred =
      voices.find((v) => /en-IN/i.test(v.lang)) ||
      voices.find((v) => /^en/i.test(v.lang)) ||
      null
    if (preferred) {
      utterance.voice = preferred
    }

    utterance.onstart = () => opts.onStart?.()
    utterance.onend = () => {
      opts.onEnd?.()
      resolve()
    }
    utterance.onerror = (event) => {
      opts.onError?.(event)
      const err = event?.error
      if (err === 'interrupted' || err === 'canceled') {
        resolve()
        return
      }
      reject(new Error(err || 'Speech synthesis failed'))
    }

    window.setTimeout(() => {
      window.speechSynthesis.speak(utterance)
    }, 40)
  })
}

export function buildPrescriptionSpeech(meta, items) {
  if (!meta) return ''
  const lines = [
    `Prescription ${meta.prescription_number || ''}.`,
    meta.patient_name ? `Patient: ${meta.patient_name}.` : '',
    meta.doctor_name ? `Prescribed by: ${meta.doctor_name}.` : '',
    `Status: ${meta.status || 'unknown'}.`,
  ]

  const list = items || []
  if (list.length === 0) {
    lines.push('No medicines listed.')
  } else {
    lines.push(`There are ${list.length} medicine${list.length === 1 ? '' : 's'}.`)
    list.forEach((item, index) => {
      lines.push(
        `Medicine ${index + 1}: ${item.medicine_name}. Dosage ${item.dosage}. Frequency ${item.frequency}. Duration ${item.duration}.`,
      )
      if (item.instructions) {
        lines.push(`Instructions: ${item.instructions}.`)
      }
    })
  }

  if (meta.notes) {
    lines.push(`Clinician notes: ${meta.notes}.`)
  }

  lines.push(
    'This recommendation is not a medical diagnosis. Please consult a licensed healthcare professional.',
  )

  return lines.filter(Boolean).join(' ')
}

export function buildExplanationSpeech(explanation, prescriptionNumber) {
  if (!explanation) return ''
  const lines = [
    prescriptionNumber
      ? `AI explanation for prescription ${prescriptionNumber}.`
      : 'AI prescription explanation.',
    explanation.overview || '',
  ]

  ;(explanation.items || []).forEach((item, index) => {
    lines.push(`Medicine ${index + 1}: ${item.medicine_name}.`)
    lines.push(`Purpose: ${item.purpose}.`)
    lines.push(`Dosage: ${item.dosage_guidance}.`)
    lines.push(`Precautions: ${item.precautions}.`)
  })

  lines.push(
    explanation.disclaimer ||
      'This recommendation is not a medical diagnosis. Please consult a licensed healthcare professional.',
  )

  return lines.filter(Boolean).join(' ')
}
