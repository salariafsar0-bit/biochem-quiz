const API_KEY = "aa-fHWWxpcSlik41LnNKamRzyAfM6Gc1pYSbt3glx3DU0AWrUBL"; 
const API_URL = "https://api.avalai.ir/v1/chat/completions";
const MODEL_NAME = "deepseek-v4.1-flash"; 

const setupSection = document.getElementById('setupSection');
const quizSection = document.getElementById('quizSection');
const resultSection = document.getElementById('resultSection');
const timerHeader = document.getElementById('timerHeader');
const exitExamBtn = document.getElementById('exitExamBtn');
const nextBtn = document.getElementById('nextBtn');
const noteInput = document.getElementById('noteInput');
const questionText = document.getElementById('questionText');
const optionsContainer = document.getElementById('optionsContainer');
const timerDisplay = document.getElementById('timerDisplay');
const progressDisplay = document.getElementById('progressDisplay');
const reviewContainer = document.getElementById('reviewContainer');

let questions = [];
let userAnswers = []; 
let currentQuestionIndex = 0;
let timerInterval;
let timeLeft = 0;
let currentMode = 'timed'; // 'timed' | 'practice'

// خواندن فایل ورد
document.getElementById('wordFileInput').addEventListener('change', function(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function(event) {
        mammoth.extractRawText({arrayBuffer: event.target.result})
            .then(result => {
                noteInput.value = result.value;
                document.getElementById('fileNameDisplay').textContent = "✅ فایل خوانده شد.";
            })
            .catch(() => alert("خطا در خواندن فایل."));
    };
    reader.readAsArrayBuffer(file);
});

// تابع تولید سوالات
async function generateQuestions(mode) {
    const noteText = noteInput.value.trim();
    const subject = document.getElementById('subjectSelect').value;
    const difficulty = document.getElementById('difficultySelect').value;
    const numQ = parseInt(document.getElementById('numQuestions').value);

    if (!noteText) return alert('لطفاً ابتدا متن جزوه را وارد کنید.');

    // غیرفعال کردن همه دکمه‌ها
    const buttons = document.querySelectorAll('.action-grid button');
    buttons.forEach(b => b.disabled = true);
    
    if (mode === 'download_with' || mode === 'download_without') {
        document.getElementById(mode === 'download_with' ? 'downloadWithAnswersBtn' : 'downloadWithoutAnswersBtn').textContent = '⏳ در حال تولید...';
    } else {
        document.getElementById(mode === 'timed' ? 'startTimedBtn' : 'startPracticeBtn').textContent = '⏳ در حال تولید...';
    }

    let difficultyPrompt = "";
    if (difficulty === "دشوار") {
        difficultyPrompt = "سوالات باید سطح بالا، بالینی، طولانی و به صورت سناریو (Case-based) باشند.";
    } else if (difficulty === "متوسط") {
        difficultyPrompt = "سوالات ترکیبی از مفاهیم پایه و تحلیل باشند.";
    } else {
        difficultyPrompt = "سوالات مستقیم و بر اساس مفاهیم پایه باشند.";
    }

    const prompt = `
    تو یک استاد متخصص در درس "${subject}" هستی. بر اساس متن زیر، دقیقا ${numQ} تست چهارگزینه‌ای طراحی کن.
    سطح دشواری: ${difficulty} (${difficultyPrompt})
    
    خروجی فقط و فقط یک آبجکت JSON معتبر با ساختار زیر باشد:
    {
      "questions": [
        {
          "question": "متن سوال",
          "options": ["گزینه۱", "گزینه۲", "گزینه۳", "گزینه۴"],
          "correctIndex": 0,
          "explanation": "توضیح علمی"
        }
      ]
    }
    متن جزوه: ${noteText}
    `;

    try {
        const response = await fetch(API_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${API_KEY}` },
            body: JSON.stringify({ model: MODEL_NAME, messages: [{ role: "user", content: prompt }] })
        });

        if (!response.ok) throw new Error(`خطای سرور: ${response.status}`);
        
        const data = await response.json();
        let content = data.choices[0].message.content.replace(/```json/g, '').replace(/```/g, '').trim();
        let parsedData = JSON.parse(content);
        
        questions = parsedData.questions || parsedData;
        questions = questions.filter(q => q.question && q.options && q.options.length > 0);
        if(questions.length === 0) throw new Error("هیچ سوالی تولید نشد.");

        if (mode === 'download_with') {
            generateWordFile(true);
            resetButtons();
        } else if (mode === 'download_without') {
            generateWordFile(false);
            resetButtons();
        } else {
            currentMode = mode;
            startQuiz();
        }

    } catch (error) {
        alert('مشکل در تولید:\n' + error.message);
        resetButtons();
    }
}

function resetButtons() {
    const buttons = document.querySelectorAll('.action-grid button');
    buttons.forEach(b => b.disabled = false);
    document.getElementById('startTimedBtn').textContent = '⏱ آزمون آنلاین (با تایمر)';
    document.getElementById('startPracticeBtn').textContent = '🧠 تمرین آزاد (بدون تایمر)';
    document.getElementById('downloadWithAnswersBtn').textContent = '📥 دانلود ورد (با پاسخ)';
    document.getElementById('downloadWithoutAnswersBtn').textContent = '📥 دانلود ورد (بدون پاسخ)';
}

// اتصال دکمه‌ها
document.getElementById('startTimedBtn').addEventListener('click', () => generateQuestions('timed'));
document.getElementById('startPracticeBtn').addEventListener('click', () => generateQuestions('practice'));
document.getElementById('downloadWithAnswersBtn').addEventListener('click', () => generateQuestions('download_with'));
document.getElementById('downloadWithoutAnswersBtn').addEventListener('click', () => generateQuestions('download_without'));

function startQuiz() {
    setupSection.classList.add('hidden');
    quizSection.classList.remove('hidden');
    
    currentQuestionIndex = 0;
    userAnswers = new Array(questions.length).fill(null); 

    if (currentMode === 'timed') {
        timerHeader.classList.remove('hidden');
        exitExamBtn.classList.add('hidden');
        
        const timeLimit = parseInt(document.getElementById('timeLimit').value);
        timeLeft = timeLimit * 60;
        
        updateTimerDisplay();
        timerInterval = setInterval(() => {
            timeLeft--;
            updateTimerDisplay();
            if (timeLeft <= 0) endQuiz();
        }, 1000);
    } else {
        timerHeader.classList.add('hidden');
        exitExamBtn.classList.remove('hidden');
    }

    showQuestion();
}

function updateTimerDisplay() {
    const m = Math.floor(timeLeft / 60).toString().padStart(2, '0');
    const s = (timeLeft % 60).toString().padStart(2, '0');
    timerDisplay.textContent = `⏱ ${m}:${s}`;
}

function showQuestion() {
    const q = questions[currentQuestionIndex];
    progressDisplay.textContent = `سوال ${currentQuestionIndex + 1} از ${questions.length}`;
    questionText.textContent = q.question;
    nextBtn.classList.add('hidden');
    optionsContainer.innerHTML = '';
    
    q.options.forEach((opt, index) => {
        const btn = document.createElement('button');
        btn.className = 'option-btn';
        btn.textContent = opt;
        
        if (userAnswers[currentQuestionIndex] === index) {
            btn.classList.add('selected');
        }
        
        btn.onclick = () => selectOption(index, btn);
        optionsContainer.appendChild(btn);
    });
    
    if (userAnswers[currentQuestionIndex] !== null) nextBtn.classList.remove('hidden');
}

function selectOption(selectedIndex, btn) {
    userAnswers[currentQuestionIndex] = selectedIndex; 
    
    const allBtns = optionsContainer.querySelectorAll('.option-btn');
    allBtns.forEach(b => b.classList.remove('selected'));

    btn.classList.add('selected');

    nextBtn.classList.remove('hidden');
    nextBtn.textContent = (currentQuestionIndex === questions.length - 1) ? 'پایان آزمون 🏁' : 'سوال بعدی ⬅';
}

nextBtn.addEventListener('click', () => {
    if (currentQuestionIndex < questions.length - 1) {
        currentQuestionIndex++;
        showQuestion();
    } else {
        endQuiz();
    }
});

// پایان آزمون در حالت تمرین آزاد
exitExamBtn.addEventListener('click', () => {
    endQuiz();
});

function endQuiz() {
    clearInterval(timerInterval);
    quizSection.classList.add('hidden');
    resultSection.classList.remove('hidden');

    let correctCount = 0;
    let reviewHTML = '<h3 style="margin-bottom: 1rem; color: #00e5ff;">📝 بررسی پاسخ‌ها</h3>';

    questions.forEach((q, index) => {
        const userAns = userAnswers[index];
        const isCorrect = userAns === q.correctIndex;
        if (isCorrect) correctCount++;

        reviewHTML += `
            <div style="margin-bottom: 1.5rem; padding-bottom: 1rem; border-bottom: 1px solid rgba(255,255,255,0.1);">
                <p style="font-weight: bold; margin-bottom: 0.5rem;">${index + 1}. ${q.question}</p>
                <p style="color: ${isCorrect ? '#00ffcc' : '#ef4444'};">
                    پاسخ شما: ${userAns !== null ? q.options[userAns] : 'بدون پاسخ'} ${isCorrect ? '✅' : '❌'}
                </p>
                ${!isCorrect ? `<p style="color: #00ffcc; margin-top: 0.3rem;">پاسخ صحیح: ${q.options[q.correctIndex]}</p>` : ''}
                <p style="color: #94a3b8; font-size: 0.9rem; margin-top: 0.5rem;">توضیح: ${q.explanation}</p>
            </div>`;
    });

    const finalScore = Math.round((correctCount / questions.length) * 100);
    document.getElementById('finalScore').textContent = finalScore;
    document.getElementById('correctCount').textContent = correctCount;
    document.getElementById('wrongCount').textContent = questions.length - correctCount;
    reviewContainer.innerHTML = reviewHTML;
}

document.getElementById('retakeBtn').addEventListener('click', () => {
    resultSection.classList.add('hidden');
    setupSection.classList.remove('hidden');
    resetButtons();
    questions = [];
    window.scrollTo(0, 0);
});

// 📄 تابع تولید فایل Word
function generateWordFile(withAnswers) {
    const header = "<html xmlns:o='urn:schemas-microsoft-com:office:office' " +
        "xmlns:w='urn:schemas-microsoft-com:office:word' " +
        "xmlns='http://www.w3.org/TR/REC-html40'>" +
        "<head><meta charset='utf-8'><title>آزمون</title>" +
        "<style>body { font-family: 'B Nazanin', 'Tahoma', sans-serif; direction: rtl; font-size: 14pt; } " +
        ".question { font-weight: bold; margin-top: 20px; } " +
        ".option { margin-right: 20px; } " +
        ".answer { color: green; margin-top: 10px; }</style></head><body>";
    const footer = "</body></html>";
    
    let content = `
        <h1 style="text-align: center;">آزمون - تیم NetPHP.ir</h1>
        <hr>
    `;

    questions.forEach((q, i) => {
        content += `
            <div style="margin-bottom: 20px;">
                <div class="question">${i+1}. ${q.question}</div>
                ${q.options.map((opt, idx) => `<div class="option">${idx+1}) ${opt}</div>`).join('')}
        `;
        
        if (withAnswers) {
            content += `
                <div class="answer">
                    <strong>پاسخ صحیح: گزینه ${q.correctIndex + 1}</strong><br>
                    <strong>توضیح:</strong> ${q.explanation}
                </div>
            `;
        }
        
        content += `</div>`;
    });

    const sourceHTML = header + content + footer;
    const blob = new Blob(['\ufeff', sourceHTML], { type: 'application/msword' });

    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = withAnswers ? 'Quiz_With_Answers.doc' : 'Quiz_No_Answers.doc';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

document.getElementById('pdfBtn').addEventListener('click', () => {
    generateWordFile(true); 
});
