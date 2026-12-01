
const form = document.getElementById('recommendation-form');
const movieResult = document.getElementById('movie-result');

form.addEventListener('submit', (event) => {
    event.preventDefault();

    const filters = {
        genre: document.getElementById('genre').value,
        decade: document.getElementById('decade').value,
        duration: document.getElementById('duration').value,
        rating: document.getElementById('rating').value
    };

    console.log('Selected filters:', filters);

    movieResult.textContent =
        'Filtros seleccionados. Próximamente, tu película.';
});
