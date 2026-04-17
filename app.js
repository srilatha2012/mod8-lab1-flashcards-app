import { loadState, saveState } from './storage.js';

// Wait until the page has finished loading before running the app.
document.addEventListener('DOMContentLoaded', () => {
    const savedState = loadState();
    const defaultDecks = [
        {
            id: 'biology',
            name: 'Biology',
            cards: [
                {
                    id: 'card-1',
                    front: 'What is the powerhouse of the cell?',
                    back: 'The mitochondrion.',
                    isFlipped: false
                }
            ]
        },
        { id: 'history', name: 'History', cards: [] },
        { id: 'languages', name: 'Languages', cards: [] },
        { id: 'math', name: 'Math', cards: [] }
    ];

    // Load saved state if available, otherwise use defaults.
    let decks = savedState?.decks ?? defaultDecks;

    // Track which deck is currently selected.
    let selectedDeckId = decks[0]?.id || null;

    // Remember if the modal is open for creating or editing a deck.
    let modalMode = 'create';

    // Keep the element that opened the modal so we can return focus to it.
    let lastFocusedElement = null;

    // Track card form mode and values for create/edit.
    let cardFormMode = 'create';
    let cardEditingId = null;
    let cardFormValues = { front: '', back: '' };

    // Search state for filtering displayed cards.
    let searchQuery = '';

    // Track study mode state and the active card index.
    let studyMode = false;
    let studyDeckId = null;
    let studyCardIndex = 0;

    function debounce(fn, delay) {
        let timerId = null;
        return (...args) => {
            clearTimeout(timerId);
            timerId = setTimeout(() => fn(...args), delay);
        };
    }

    function escapeHtml(value) {
        return String(value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    const debouncedSearch = debounce((value) => {
        searchQuery = value;
        renderMain();
    }, 300);

    function persistState() {
        saveState({ decks });
    }

    // Find the key page elements we need to update.
    const deckList = document.querySelector('.deck-list');
    const cardArea = document.querySelector('.card-area');
    const addDeckButton = document.getElementById('add-deck');
    const editDeckButton = document.getElementById('edit-deck');
    const deleteDeckButton = document.getElementById('delete-deck');
    const modalBackdrop = document.getElementById('deck-modal');
    const deckForm = document.getElementById('deck-form');
    const deckNameInput = document.getElementById('deck-name');
    const modalTitle = document.getElementById('modal-title');
    const cancelButton = deckForm.querySelector('[data-action="cancel"]');
    const closeButton = modalBackdrop.querySelector('.modal-close');

    // Find the deck object that matches the currently selected ID.
    function getSelectedDeck() {
        return decks.find((deck) => deck.id === selectedDeckId) || null;
    }

    // Render the sidebar deck list from the decks array.
    function renderDeckList() {
        deckList.innerHTML = '';

        decks.forEach((deck) => {
            const listItem = document.createElement('li');
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'deck-item';
            button.dataset.id = deck.id;
            button.textContent = deck.name;

            // Mark the selected deck visually and for screen readers.
            if (deck.id === selectedDeckId) {
                button.classList.add('active');
                button.setAttribute('aria-current', 'true');
            }

            button.addEventListener('click', () => {
                // Change the selected deck when the user clicks it.
                selectedDeckId = deck.id;
                renderDeckList();
                renderMain();
            });

            listItem.appendChild(button);
            deckList.appendChild(listItem);
        });

        updateDeckActions();
    }

    // Enable or disable edit/delete buttons depending on selection.
    function updateDeckActions() {
        const selectedDeck = getSelectedDeck();
        const disabled = selectedDeck === null;
        editDeckButton.disabled = disabled;
        deleteDeckButton.disabled = disabled;
    }

    function findCard(cardId) {
        const selectedDeck = getSelectedDeck();
        return selectedDeck?.cards.find((card) => card.id === cardId) || null;
    }

    function createCard(front, back) {
        const selectedDeck = getSelectedDeck();

        if (!selectedDeck) {
            return;
        }

        selectedDeck.cards.unshift({
            id: `card-${Date.now()}`,
            front,
            back,
            isFlipped: false
        });

        cardFormMode = 'create';
        cardEditingId = null;
        cardFormValues = { front: '', back: '' };
        renderMain();
        persistState();
    }

    function updateCard(cardId, front, back) {
        const card = findCard(cardId);

        if (!card) {
            return;
        }

        card.front = front;
        card.back = back;
        cardFormMode = 'create';
        cardEditingId = null;
        cardFormValues = { front: '', back: '' };
        renderMain();
        persistState();
    }

    function enterStudyMode(deckId) {
        const deck = decks.find((deckItem) => deckItem.id === deckId);
        if (!deck || deck.cards.length === 0) {
            return;
        }

        studyMode = true;
        studyDeckId = deckId;
        studyCardIndex = 0;
        document.addEventListener('keydown', handleStudyKeydown);
        renderStudyView();
    }

    function exitStudyMode() {
        studyMode = false;
        studyDeckId = null;
        studyCardIndex = 0;
        document.removeEventListener('keydown', handleStudyKeydown);
        renderMain();
    }

    function renderStudyView() {
        const deck = decks.find((deckItem) => deckItem.id === studyDeckId);
        if (!deck || deck.cards.length === 0) {
            exitStudyMode();
            return;
        }

        const card = deck.cards[studyCardIndex];
        cardArea.innerHTML = `
            <section class="study-header">
                <div>
                    <h3>Study: ${escapeHtml(deck.name)}</h3>
                    <p>Card ${studyCardIndex + 1} of ${deck.cards.length}</p>
                </div>
                <button type="button" class="btn btn-tertiary" data-action="exit-study">Exit</button>
            </section>
            <article class="card ${card.isFlipped ? 'is-flipped' : ''}" data-card-id="${card.id}">
                <div class="card-inner">
                    <div class="card-face card-front">
                        <h3>Front</h3>
                        <p>${escapeHtml(card.front)}</p>
                    </div>
                    <div class="card-face card-back">
                        <h3>Back</h3>
                        <p>${escapeHtml(card.back)}</p>
                    </div>
                </div>
            </article>
            <div class="study-help">
                <p>Use Space to flip, ← / → to move, Escape to exit.</p>
            </div>
        `;
    }

    function handleStudyKeydown(event) {
        if (!studyMode) {
            return;
        }

        const deck = decks.find((deckItem) => deckItem.id === studyDeckId);
        if (!deck || deck.cards.length === 0) {
            exitStudyMode();
            return;
        }

        if (event.key === 'Escape') {
            event.preventDefault();
            exitStudyMode();
            return;
        }

        if (event.key === ' ' || event.key === 'Enter') {
            event.preventDefault();
            const card = deck.cards[studyCardIndex];
            card.isFlipped = !card.isFlipped;
            renderStudyView();
            return;
        }

        if (event.key === 'ArrowRight' || event.key.toLowerCase() === 'd') {
            event.preventDefault();
            studyCardIndex = Math.min(studyCardIndex + 1, deck.cards.length - 1);
            renderStudyView();
            return;
        }

        if (event.key === 'ArrowLeft' || event.key.toLowerCase() === 'a') {
            event.preventDefault();
            studyCardIndex = Math.max(studyCardIndex - 1, 0);
            renderStudyView();
            return;
        }
    }

    function deleteCard(cardId) {
        const selectedDeck = getSelectedDeck();

        if (!selectedDeck) {
            return;
        }

        selectedDeck.cards = selectedDeck.cards.filter((card) => card.id !== cardId);

        if (cardEditingId === cardId) {
            cardFormMode = 'create';
            cardEditingId = null;
            cardFormValues = { front: '', back: '' };
        }

        renderMain();
        persistState();
    }

    function toggleCardFlip(cardId) {
        const card = findCard(cardId);

        if (!card) {
            return;
        }

        card.isFlipped = !card.isFlipped;
        renderMain();
        persistState();
    }

    function handleCardAreaClick(event) {
        const actionElement = event.target.closest('[data-action]');

        if (!actionElement) {
            return;
        }

        const action = actionElement.dataset.action;
        const cardId = actionElement.dataset.id;

        if (action === 'new-card') {
            cardFormMode = 'create';
            cardEditingId = null;
            cardFormValues = { front: '', back: '' };
            renderMain();
            return;
        }

        if (action === 'cancel-card') {
            cardFormMode = 'create';
            cardEditingId = null;
            cardFormValues = { front: '', back: '' };
            renderMain();
            return;
        }

        if (action === 'edit') {
            const card = findCard(cardId);

            if (!card) {
                return;
            }

            cardFormMode = 'edit';
            cardEditingId = cardId;
            cardFormValues = { front: card.front, back: card.back };
            renderMain();
            return;
        }

        if (action === 'delete') {
            deleteCard(cardId);
            return;
        }

        if (action === 'study') {
            enterStudyMode(selectedDeckId);
            return;
        }

        if (action === 'exit-study') {
            exitStudyMode();
            return;
        }

        if (action === 'flip') {
            toggleCardFlip(cardId);
            return;
        }
    }

    function handleCardFormSubmit(event) {
        if (event.target.id !== 'card-form') {
            return;
        }

        event.preventDefault();
        const formData = new FormData(event.target);
        const front = formData.get('front')?.toString().trim();
        const back = formData.get('back')?.toString().trim();

        if (!front || !back) {
            return;
        }

        if (cardFormMode === 'edit' && cardEditingId) {
            updateCard(cardEditingId, front, back);
        } else {
            createCard(front, back);
        }
    }

    // Render the main content area for the selected deck.
    function renderMain() {
        const selectedDeck = getSelectedDeck();
        cardArea.innerHTML = '';

        if (!selectedDeck) {
            cardArea.innerHTML = `
                <article class="flashcard">
                    <h3>No deck selected</h3>
                    <p>Select a deck from the sidebar or create a new one.</p>
                </article>
            `;
            return;
        }

        const totalCount = selectedDeck.cards.length;
        const query = searchQuery.trim().toLowerCase();
        const cards = selectedDeck.cards.filter((card) => {
            if (!query) {
                return true;
            }

            return (
                card.front.toLowerCase().includes(query) ||
                card.back.toLowerCase().includes(query)
            );
        });

        const cardCount = cards.length;
        const matchMessage = query
            ? `${cardCount} ${cardCount === 1 ? 'match' : 'matches'} of ${totalCount}`
            : `${totalCount} ${totalCount === 1 ? 'card' : 'cards'}`;
        const emptyCopy = totalCount === 0
            ? 'Add a card to begin flipping and studying.'
            : 'No cards match your search.';

        const cardItems = cards
            .map(
                (card) => `
                <article class="card ${card.isFlipped ? 'is-flipped' : ''}" data-card-id="${card.id}">
                    <div class="card-inner">
                        <div class="card-face card-front">
                            <h3>Front</h3>
                            <p>${escapeHtml(card.front)}</p>
                        </div>
                        <div class="card-face card-back">
                            <h3>Back</h3>
                            <p>${escapeHtml(card.back)}</p>
                        </div>
                    </div>
                    <div class="card-actions">
                        <button type="button" class="btn btn-secondary" data-action="flip" data-id="${card.id}">Flip</button>
                        <button type="button" class="btn btn-secondary" data-action="edit" data-id="${card.id}">Edit</button>
                        <button type="button" class="btn btn-tertiary" data-action="delete" data-id="${card.id}">Delete</button>
                    </div>
                </article>
            `
            )
            .join('');

        cardArea.innerHTML = `
            <div class="deck-header">
                <div>
                    <h3>${escapeHtml(selectedDeck.name)}</h3>
                    <p>${matchMessage}</p>
                </div>
                <div class="deck-header-actions">
                    <button type="button" class="btn btn-secondary" data-action="study">Study deck</button>
                    <button type="button" class="btn btn-primary" data-action="new-card">Add card</button>
                </div>
            </div>

            <div class="search-row">
                <label class="search-label" for="card-search">Search cards</label>
                <input id="card-search" type="search" value="${escapeHtml(searchQuery)}" placeholder="Search front or back" />
                <span class="search-count">${matchMessage}</span>
            </div>

            <section class="card-grid">
                ${cardCount ? cardItems : `
                    <article class="flashcard">
                        <h3>${emptyCopy}</h3>
                        <p>${totalCount === 0 ? 'Create your first card to start studying.' : 'Try a different search term.'}</p>
                    </article>
                `}
            </section>

            <section class="card-form-area">
                <h3 id="card-form-title">${cardFormMode === 'edit' ? 'Edit card' : 'Add new card'}</h3>
                <form id="card-form">
                    <label for="card-front">Front</label>
                    <textarea id="card-front" name="front" rows="3" required>${cardFormValues.front}</textarea>

                    <label for="card-back">Back</label>
                    <textarea id="card-back" name="back" rows="3" required>${cardFormValues.back}</textarea>

                    <div class="modal-actions">
                        <button class="btn btn-secondary" type="button" data-action="cancel-card">Cancel</button>
                        <button class="btn btn-primary" type="submit">${cardFormMode === 'edit' ? 'Save card' : 'Add card'}</button>
                    </div>
                </form>
            </section>
        `;
    }

    // Open the modal and prepare it for either create or edit.
    function openModal(mode, opener) {
        modalMode = mode;
        lastFocusedElement = opener;
        const selectedDeck = getSelectedDeck();

        if (mode === 'edit' && selectedDeck) {
            modalTitle.textContent = 'Rename deck';
            deckNameInput.value = selectedDeck.name;
        } else {
            modalTitle.textContent = 'New deck';
            deckForm.reset();
            deckNameInput.value = '';
        }

        modalBackdrop.classList.remove('hidden');
        document.body.classList.add('no-scroll');
        deckNameInput.focus();
    }

    // Close the modal and restore the last focused element.
    function closeModal() {
        modalBackdrop.classList.add('hidden');
        document.body.classList.remove('no-scroll');

        if (lastFocusedElement instanceof HTMLElement) {
            lastFocusedElement.focus();
        }

        lastFocusedElement = null;
        deckForm.reset();
    }

    // Add a new deck to the in-memory list.
    function createDeck(name) {
        const id = `deck-${Date.now()}`;
        decks.push({ id, name, cards: [] });
        selectedDeckId = id;
        renderDeckList();
        renderMain();
        persistState();
    }

    // Change the name of the selected deck.
    function renameDeck(name) {
        const selectedDeck = getSelectedDeck();

        if (!selectedDeck) {
            return;
        }

        selectedDeck.name = name;
        renderDeckList();
        renderMain();
        persistState();
    }

    // Delete the selected deck from the in-memory list.
    function deleteDeck() {
        const index = decks.findIndex((deck) => deck.id === selectedDeckId);

        if (index < 0) {
            return;
        }

        decks.splice(index, 1);
        selectedDeckId = decks[0]?.id || null;
        renderDeckList();
        renderMain();
        persistState();
    }

    // Keep keyboard focus inside the modal while it is open.
    function trapFocus(event) {
        function isVisible(element) {
            const style = getComputedStyle(element);
            return (
                style.display !== 'none' &&
                style.visibility !== 'hidden' &&
                element.getClientRects().length > 0
            );
        }

        const focusables = Array.from(
            modalBackdrop.querySelectorAll(
                'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
            )
        ).filter(isVisible);

        if (focusables.length === 0) {
            return;
        }

        const activeIndex = focusables.indexOf(document.activeElement);
        const direction = event.shiftKey ? -1 : 1;
        let nextIndex = activeIndex + direction;

        if (activeIndex === -1) {
            // If focus somehow left the modal, move into the correct end.
            nextIndex = event.shiftKey ? focusables.length - 1 : 0;
        }

        if (nextIndex < 0) {
            nextIndex = focusables.length - 1;
        } else if (nextIndex >= focusables.length) {
            nextIndex = 0;
        }

        event.preventDefault();
        focusables[nextIndex].focus();
    }

    // Handle keyboard events while the modal is open.
    function handleDocumentKeydown(event) {
        if (modalBackdrop.classList.contains('hidden')) {
            return;
        }

        if (event.key === 'Escape') {
            event.preventDefault();
            closeModal();
            return;
        }

        if (event.key === 'Tab') {
            trapFocus(event);
        }
    }

    // Close the modal when the user clicks outside the dialog.
    function handleBackdropClick(event) {
        if (event.target === modalBackdrop) {
            closeModal();
        }
    }

    // Wire up all button and form event listeners.
    addDeckButton.addEventListener('click', (event) => {
        openModal('create', event.currentTarget);
    });

    editDeckButton.addEventListener('click', (event) => {
        openModal('edit', event.currentTarget);
    });

    deleteDeckButton.addEventListener('click', deleteDeck);
    cancelButton.addEventListener('click', closeModal);
    closeButton.addEventListener('click', closeModal);
    deckForm.addEventListener('submit', (event) => {
        event.preventDefault();

        const deckName = deckNameInput.value.trim();

        if (!deckName) {
            return;
        }

        if (modalMode === 'edit') {
            renameDeck(deckName);
        } else {
            createDeck(deckName);
        }

        closeModal();
    });

    cardArea.addEventListener('click', handleCardAreaClick);
    cardArea.addEventListener('input', (event) => {
        if (event.target.id === 'card-search') {
            debouncedSearch(event.target.value);
        }
    });
    cardArea.addEventListener('submit', handleCardFormSubmit);

    modalBackdrop.addEventListener('click', handleBackdropClick);
    document.addEventListener('keydown', handleDocumentKeydown);

    // Render the initial page state.
    renderDeckList();
    renderMain();
});