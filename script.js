// Game state
let gameState = {
    currentMode: '',
    shapes: [],
    currentQuestion: null,
    score: 0,
    lives: 3,
    timeStarted: null,
    correctAnswers: 0,
    totalAnswers: 0,
    isGameActive: false,
    round: 1,
    questionStartTime: null,
    questionTimeLimit: null,
    questionTimer: null
};

// Game data - added rectangle
const SHAPES = ['circle', 'square', 'triangle', 'diamond', 'rectangle'];
const COLORS = ['red', 'blue', 'yellow', 'green', 'purple', 'orange'];
const WORDS = [
    'House', 'Car', 'Dog', 'Cat', 'Tree', 'Book', 'Phone', 'Chair', 'Table', 'Window',
    'Door', 'Light', 'Water', 'Fire', 'Moon', 'Star', 'Cloud', 'Bird', 'Fish', 'Flower',
    'Apple', 'Music', 'Dance', 'Dream', 'Ocean', 'River', 'Stone', 'Glass', 'Paper', 'Heart'
];

const COLOR_NAMES = {
    red: 'Red',
    blue: 'Blue', 
    yellow: 'Yellow',
    green: 'Green',
    purple: 'Purple',
    orange: 'Orange'
};

const SHAPE_NAMES = {
    circle: 'Circle',
    square: 'Square',
    triangle: 'Triangle',
    diamond: 'Diamond',
    rectangle: 'Rectangle'
};

const ORDINALS = ['First', 'Second', 'Third', 'Fourth', 'Fifth'];

// Utility functions
function getRandomElement(array) {
    return array[Math.floor(Math.random() * array.length)];
}

function shuffleArray(array) {
    const shuffled = [...array];
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
}

function formatTime(seconds) {
    if (seconds < 60) {
        return `${seconds}s`;
    }
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
}

// Theme management
function toggleTheme() {
    const body = document.body;
    const themeIcon = document.querySelector('.theme-icon');
    
    if (body.hasAttribute('data-theme')) {
        body.removeAttribute('data-theme');
        themeIcon.textContent = '🌙';
    } else {
        body.setAttribute('data-theme', 'light');
        themeIcon.textContent = '☀️';
    }
}

// Screen management
function showScreen(screenId) {
    document.querySelectorAll('.screen').forEach(screen => {
        screen.classList.remove('active');
    });
    document.getElementById(screenId).classList.add('active');
    
    // Show/hide quit button
    const quitBtn = document.getElementById('quit-btn');
    if (screenId === 'game-screen') {
        quitBtn.style.display = 'block';
    } else {
        quitBtn.style.display = 'none';
    }
}

function showMenu() {
    resetGame();
    showScreen('main-menu');
}

function quitGame() {
    if (confirm('Are you sure you want to quit the current game?')) {
        showMenu();
    }
}

// Game initialization
function startGame(mode) {
    gameState.currentMode = mode;
    gameState.score = 0;
    gameState.lives = 3;
    gameState.correctAnswers = 0;
    gameState.totalAnswers = 0;
    gameState.timeStarted = Date.now();
    gameState.isGameActive = true;
    gameState.round = 1;
    
    // Set per-question time limits - UPDATED TIMING
    switch (mode) {
        case 'easy':
            gameState.questionTimeLimit = null; // No time limit
            break;
        case 'challenge':
        case 'hard':
            gameState.questionTimeLimit = 7; // 7 seconds per question
            break;
        case 'endless':
            gameState.questionTimeLimit = 10; // Start at 10 seconds
            break;
    }
    
    showScreen('game-screen');
    generateShapes();
    generateQuestion();
    startQuestionTimer();
    
    // Focus input
    setTimeout(() => {
        document.getElementById('answer-input').focus();
    }, 100);
}

function startQuestionTimer() {
    gameState.questionStartTime = Date.now();
    
    if (gameState.questionTimer) {
        clearInterval(gameState.questionTimer);
    }
    
    gameState.questionTimer = setInterval(() => {
        if (!gameState.isGameActive) {
            clearInterval(gameState.questionTimer);
            return;
        }
        
        updateQuestionTimer();
        
        if (gameState.questionTimeLimit) {
            const elapsed = Math.floor((Date.now() - gameState.questionStartTime) / 1000);
            if (elapsed >= gameState.questionTimeLimit) {
                // Time's up - treat as wrong answer
                gameState.lives--;
                gameState.totalAnswers++;
                showFeedback(false);
                
                if (gameState.lives <= 0) {
                    setTimeout(gameOver, 800);
                } else {
                    setTimeout(() => {
                        nextQuestion();
                    }, 800);
                }
            }
        }
    }, 100);
}

function updateQuestionTimer() {
    const elapsed = Math.floor((Date.now() - gameState.questionStartTime) / 1000);
    
    document.getElementById('lives-count').textContent = gameState.lives;
    document.getElementById('score').textContent = gameState.score;
    
    if (gameState.questionTimeLimit) {
        const remaining = Math.max(0, gameState.questionTimeLimit - elapsed);
        document.getElementById('time').textContent = remaining + 's';
        
        // Add visual warning when time is low
        const timeElement = document.getElementById('time');
        if (remaining <= 2) {
            timeElement.style.color = 'var(--error-color)';
            timeElement.style.animation = 'pulse 0.5s infinite';
        } else if (remaining <= 4) {
            timeElement.style.color = 'var(--accent-tertiary)';
            timeElement.style.animation = 'none';
        } else {
            timeElement.style.color = 'var(--accent-primary)';
            timeElement.style.animation = 'none';
        }
    } else {
        document.getElementById('time').textContent = elapsed + 's';
    }
}

function nextQuestion() {
    // Update endless mode timing - reduce 1 second every 3 questions
    if (gameState.currentMode === 'endless' && gameState.totalAnswers > 0 && gameState.totalAnswers % 3 === 0) {
        gameState.questionTimeLimit = Math.max(3, gameState.questionTimeLimit - 1); // Minimum 3 seconds
        gameState.round++;
    }
    
    generateShapes();
    generateQuestion();
    startQuestionTimer();
    
    const input = document.getElementById('answer-input');
    input.value = '';
    input.focus();
}

function resetGame() {
    gameState.isGameActive = false;
    if (gameState.questionTimer) {
        clearInterval(gameState.questionTimer);
        gameState.questionTimer = null;
    }
}

// Improved shape generation with better randomization
function generateShapes() {
    const container = document.getElementById('shapes-container');
    container.innerHTML = '';
    
    let shapeCount;
    switch (gameState.currentMode) {
        case 'hard':
            shapeCount = 4;
            break;
        case 'endless':
            shapeCount = Math.min(3 + Math.floor(gameState.round / 3), 5);
            break;
        default:
            shapeCount = 3;
    }
    
    gameState.shapes = [];
    
    // Simple random generation - no complex tracking
    for (let i = 0; i < shapeCount; i++) {
        const shape = getRandomElement(SHAPES);
        const color = getRandomElement(COLORS);
        const word = getRandomElement(WORDS);
        
        gameState.shapes.push({ shape, color, word });
    }
    
    // Create visual elements
    gameState.shapes.forEach(shapeData => {
        const card = document.createElement('div');
        card.className = 'shape-card';
        
        const shapeElement = document.createElement('div');
        shapeElement.className = `shape ${shapeData.shape} ${shapeData.color}`;
        
        const wordElement = document.createElement('div');
        wordElement.className = 'shape-word';
        wordElement.textContent = shapeData.word;
        
        card.appendChild(shapeElement);
        card.appendChild(wordElement);
        container.appendChild(card);
    });
}

// Question generation
function generateQuestion() {
    const questionTypes = ['color', 'shape', 'word'];
    const questionType = getRandomElement(questionTypes);
    const position = Math.floor(Math.random() * gameState.shapes.length);
    const ordinal = ORDINALS[position];
    
    let questionText, correctAnswer;
    
    switch (questionType) {
        case 'color':
            questionText = `${ordinal} color?`;
            correctAnswer = COLOR_NAMES[gameState.shapes[position].color];
            break;
        case 'shape':
            questionText = `${ordinal} shape?`;
            correctAnswer = SHAPE_NAMES[gameState.shapes[position].shape];
            break;
        case 'word':
            questionText = `${ordinal} word?`;
            correctAnswer = gameState.shapes[position].word;
            break;
    }
    
    gameState.currentQuestion = {
        type: questionType,
        position: position,
        text: questionText,
        answer: correctAnswer.toLowerCase() // Store as lowercase for comparison
    };
    
    gameState.questionStartTime = Date.now();
    document.getElementById('question').textContent = questionText;
}

// Answer handling with proper Enter key support and FIXED comparison
function submitAnswer() {
    const input = document.getElementById('answer-input');
    const userAnswer = input.value.trim().toLowerCase(); // Convert to lowercase and trim
    
    if (!userAnswer || !gameState.isGameActive) return;
    
    gameState.totalAnswers++;
    
    // Stop the question timer
    if (gameState.questionTimer) {
        clearInterval(gameState.questionTimer);
    }
    
    // FIXED: Proper string comparison
    if (userAnswer === gameState.currentQuestion.answer) {
        // Correct answer
        gameState.correctAnswers++;
        
        // Base score
        gameState.score += 10;
        
        // Speed bonus based on question time
        const responseTime = Date.now() - gameState.questionStartTime;
        const speedBonus = Math.max(0, Math.floor(5 - responseTime / 1000));
        gameState.score += speedBonus;
        
        // Difficulty bonus
        if (gameState.currentMode === 'hard') {
            gameState.score += 5;
        } else if (gameState.currentMode === 'endless') {
            gameState.score += gameState.round;
        }
        
        showFeedback(true);
        
        setTimeout(() => {
            nextQuestion();
        }, 800);
        
    } else {
        // Wrong answer
        gameState.lives--;
        showFeedback(false);
        
        if (gameState.lives <= 0) {
            setTimeout(gameOver, 800);
        } else {
            setTimeout(() => {
                nextQuestion();
            }, 800);
        }
    }
}

function showFeedback(isCorrect) {
    const cards = document.querySelectorAll('.shape-card');
    const targetCard = cards[gameState.currentQuestion.position];
    
    if (isCorrect) {
        targetCard.classList.add('correct');
        setTimeout(() => targetCard.classList.remove('correct'), 800);
    } else {
        targetCard.classList.add('incorrect');
        setTimeout(() => targetCard.classList.remove('incorrect'), 800);
    }
}

// Game over
function gameOver() {
    gameState.isGameActive = false;
    if (gameState.questionTimer) {
        clearInterval(gameState.questionTimer);
    }
    
    const finalTime = Math.floor((Date.now() - gameState.timeStarted) / 1000);
    const accuracy = gameState.totalAnswers > 0 ? 
        Math.round((gameState.correctAnswers / gameState.totalAnswers) * 100) : 0;
    
    document.getElementById('final-score').textContent = gameState.score;
    document.getElementById('final-time').textContent = formatTime(finalTime);
    document.getElementById('accuracy').textContent = accuracy + '%';
    
    showScreen('game-over');
}

function restartGame() {
    startGame(gameState.currentMode);
}

// Event listeners
document.addEventListener('DOMContentLoaded', function() {
    const input = document.getElementById('answer-input');
    
    // Handle Enter key for submission
    input.addEventListener('keydown', function(e) {
        if (e.key === 'Enter') {
            e.preventDefault();
            submitAnswer();
        }
    });
    
    // Auto-focus input when game screen is shown
    const observer = new MutationObserver(function(mutations) {
        mutations.forEach(function(mutation) {
            if (mutation.target.id === 'game-screen' && 
                mutation.target.classList.contains('active')) {
                setTimeout(() => {
                    input.focus();
                }, 100);
            }
        });
    });
    
    observer.observe(document.getElementById('game-screen'), {
        attributes: true,
        attributeFilter: ['class']
    });
});

// Global functions for HTML onclick handlers
window.toggleTheme = toggleTheme;
window.startGame = startGame;
window.showMenu = showMenu;
window.restartGame = restartGame;
window.submitAnswer = submitAnswer;
window.quitGame = quitGame;
