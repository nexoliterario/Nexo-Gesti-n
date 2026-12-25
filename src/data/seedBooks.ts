import type { AuthorizedUser, Book, Location, StockBalance } from '../types/domain';
import { DEFAULT_BOOKSTORE_SPLIT, STORE_SPLIT, slugify } from '../utils/format';

const NOW = new Date().toISOString();

interface RawBook {
  title: string;
  type: 'NEXO' | 'SOLO DISTRIBUCION';
  price: number;
  genre: string;
  author?: string;
  coverUrl?: string;
  isbn?: string;
}

/**
 * Los 53 títulos reales importados desde Google Sheets:
 * https://docs.google.com/spreadsheets/d/1Orc3skDbKwzCQQztMnJK91lywS5SR8fjzkF5iETpHbs
 * enriquecidos con autores/portadas del catálogo de nexoliterario.store.
 */
const RAW_SEED_BOOKS: RawBook[] = [
  { title: '1861. El año del terremoto', type: 'NEXO', price: 30000, genre: 'Ficción Histórica', author: 'María del Carmen Viñuela', coverUrl: 'https://nexoliterario.com/assets/img/books/1861.jpg' },
  { title: 'Ad Astra', type: 'NEXO', price: 28000, genre: 'Ciencia Ficción', author: 'José Luis Escalona', coverUrl: 'https://nexoliterario.com/assets/img/books/ad-astra.jpg' },
  { title: 'Agentes del desastre', type: 'NEXO', price: 25000, genre: 'Comedia romántica', author: 'Mar Briper' },
  { title: 'Antes de que fueran grandes', type: 'SOLO DISTRIBUCION', price: 20000, genre: 'Infantil', author: 'Susana González' },
  { title: 'Autoconomía', type: 'NEXO', price: 21000, genre: 'Economía', author: 'Tomás Rinaldi', coverUrl: 'https://nexoliterario.com/assets/img/books/autoconomia.jpg' },
  { title: 'Cien Espinas', type: 'NEXO', price: 19000, genre: 'Poesía', author: 'Micaela Aguirre', coverUrl: 'https://nexoliterario.com/assets/img/books/cien-espinas.jpg' },
  { title: 'Ciudad de condenados', type: 'NEXO', price: 25000, genre: 'Cuentos de terror', author: 'Gabriela Chiapa' },
  { title: 'Crisis evolutiva', type: 'SOLO DISTRIBUCION', price: 20000, genre: 'Ficción y fantasía', author: 'Carlos Galea Buzzin', coverUrl: 'https://nexoliterario.com/assets/img/books/crisis-evolutiva.jpg' },
  { title: 'Demental', type: 'SOLO DISTRIBUCION', price: 20000, genre: 'Fantasía Juvenil', author: 'Mari Vonzi' },
  { title: 'Desde la piel hacia adentro', type: 'SOLO DISTRIBUCION', price: 28000, genre: 'Poesía', author: 'Autor externo' },
  { title: 'Donde todo es azul', type: 'NEXO', price: 26000, genre: 'Novela contemporánea', author: 'María Alejandra Gil', coverUrl: 'https://nexoliterario.com/assets/img/books/donde-todo-es-azul.jpg' },
  { title: 'Dragón del mar', type: 'NEXO', price: 28000, genre: 'Novela Histórica', author: 'José Rego', coverUrl: 'https://nexoliterario.com/assets/img/books/dragon-del-mar.jpg' },
  { title: 'El hilo de oro', type: 'SOLO DISTRIBUCION', price: 30000, genre: 'Ensayo', author: 'Autores Varios (EdiUNC)' },
  { title: 'El secreto de las dos cruces', type: 'SOLO DISTRIBUCION', price: 20000, genre: 'Terror juvenil', author: 'Lelia Musa' },
  { title: 'El Teniente', type: 'SOLO DISTRIBUCION', price: 25000, genre: 'Novela', author: 'Marcelo Passano' },
  { title: 'El viaje de Elena', type: 'SOLO DISTRIBUCION', price: 20000, genre: 'Infantil', author: 'Macarena Randis' },
  { title: 'Entre lo efímero', type: 'NEXO', price: 25000, genre: 'Romance LGBT', author: 'Emma Casartelli', coverUrl: 'https://nexoliterario.com/assets/img/books/entre-lo-efimero.jpg' },
  { title: 'Flores de origami', type: 'SOLO DISTRIBUCION', price: 28000, genre: 'Novela', author: 'Graciela Oña' },
  { title: 'Guía de campo', type: 'SOLO DISTRIBUCION', price: 30000, genre: 'Turismo', author: 'Próspera' },
  { title: 'Guía de vendimia', type: 'SOLO DISTRIBUCION', price: 30000, genre: 'Turismo', author: 'Próspera' },
  { title: 'Hadbrus', type: 'SOLO DISTRIBUCION', price: 15000, genre: 'Novela/Fantasía juvenil', author: 'Mari Vonzi' },
  { title: 'Herencia de sangre', type: 'NEXO', price: 20000, genre: 'Novela fantasia oscura', author: 'Vanina Márquez', coverUrl: 'https://nexoliterario.com/assets/img/books/herencia-de-sangre.jpg' },
  { title: 'Historias indebidas', type: 'NEXO', price: 28000, genre: 'Antología', author: 'Lelia Musa', coverUrl: 'https://nexoliterario.com/assets/img/books/historias-indebidas.jpg' },
  { title: 'Jadiye. La niña de la miel', type: 'SOLO DISTRIBUCION', price: 18000, genre: 'Novela', author: 'Graciela Oña' },
  { title: 'Juego de niños', type: 'NEXO', price: 28000, genre: 'Novela Terror', author: 'Julieta P. Carrizo', coverUrl: 'https://nexoliterario.com/assets/img/books/juego-de-ninos.jpg' },
  { title: 'La Llave', type: 'SOLO DISTRIBUCION', price: 26000, genre: 'Novela', author: 'Graciela Oña' },
  { title: 'La Mendocina', type: 'SOLO DISTRIBUCION', price: 26000, genre: 'Novela Epistolar', author: 'Autor externo' },
  { title: 'La selva me habla 1', type: 'SOLO DISTRIBUCION', price: 28000, genre: 'Novela Realismo mágico', author: 'Graciela Oña' },
  { title: 'La selva me habla 2', type: 'SOLO DISTRIBUCION', price: 28000, genre: 'Novela Realismo mágico', author: 'Graciela Oña' },
  { title: 'Las huellas de la bestia', type: 'NEXO', price: 25000, genre: 'Romance LGBT', author: 'Priscila P. Alarcón', coverUrl: 'https://nexoliterario.com/assets/img/books/las-huellas-de-la-bestia.jpg' },
  { title: 'Leviatán', type: 'NEXO', price: 22000, genre: 'Fantasía', author: 'Mari Vonzi' },
  { title: 'Lo que la maternidad me hizo', type: 'SOLO DISTRIBUCION', price: 25000, genre: 'Autobiográfico', author: 'Amabel Urriola' },
  { title: 'Mamá en duelo', type: 'SOLO DISTRIBUCION', price: 25000, genre: 'Autobiográfico', author: 'Cintia Fernández' },
  { title: 'Más estaciones contigo', type: 'SOLO DISTRIBUCION', price: 15000, genre: 'Poesía', author: 'Micaela Aguirre' },
  { title: 'Miradas del destino', type: 'NEXO', price: 18000, genre: 'Romance juvenil', author: 'Melisa Rico', coverUrl: 'https://nexoliterario.com/assets/img/books/miradas-del-destino.jpg' },
  { title: 'NOVATO', type: 'SOLO DISTRIBUCION', price: 30000, genre: 'Novela', author: 'Carlos Malisani' },
  { title: 'Pantano', type: 'SOLO DISTRIBUCION', price: 23000, genre: 'Novela juvenil', author: 'Gabriela Mezzabotta' },
  { title: 'Pedagogía incendiaria', type: 'SOLO DISTRIBUCION', price: 28000, genre: 'Educativo', author: 'Abel Lisman' },
  { title: 'Pelea sin cuadrilátero', type: 'NEXO', price: 20000, genre: 'Antología', author: 'Martín Valenzuela', coverUrl: 'https://nexoliterario.com/assets/img/books/pelea-sin-cuadrilatero.jpg' },
  { title: 'Poesía sencilla para gente sencilla', type: 'NEXO', price: 28000, genre: 'Poesía', author: 'Juan Hidalgo', coverUrl: 'https://nexoliterario.com/assets/img/books/poesia-sencilla.jpg' },
  { title: 'Puente de sangre', type: 'NEXO', price: 26000, genre: 'Novela Thriller policial sobrenatural', author: 'Nicolás Almirón', coverUrl: 'https://nexoliterario.com/assets/img/books/puente-de-sangre.jpg' },
  { title: 'Resistencia', type: 'NEXO', price: 23000, genre: 'Novela fantástica', author: 'Facundo Irusta' },
  { title: 'Rumores', type: 'SOLO DISTRIBUCION', price: 23000, genre: 'Novela juvenil', author: 'Gabriela Mezzabotta' },
  { title: 'Siempre Inflamable', type: 'SOLO DISTRIBUCION', price: 15000, genre: 'Poesía', author: 'Micaela Aguirre' },
  { title: 'Siluetas de canción', type: 'NEXO', price: 0, genre: 'Cancionero', author: 'Varios Autores' },
  { title: 'Soy', type: 'SOLO DISTRIBUCION', price: 15000, genre: 'Poesía', author: 'Andrés Moreno' },
  { title: 'Tinta en las paredes', type: 'NEXO', price: 15000, genre: 'Antología oscura', author: 'Marisol Grade', coverUrl: 'https://nexoliterario.com/assets/img/books/tinta-en-las-paredes.jpg' },
  { title: 'Todas las verdades del mundo', type: 'NEXO', price: 18000, genre: 'Antología', author: 'Marcelo Passano', coverUrl: 'https://nexoliterario.com/assets/img/books/todas-las-verdades-del-mundo.jpg' },
  { title: 'Trincheras Educativas', type: 'SOLO DISTRIBUCION', price: 28000, genre: 'Educativo', author: 'Abel Lisman' },
  { title: 'Un mundo extraño', type: 'SOLO DISTRIBUCION', price: 28000, genre: 'Infantil', author: 'Macarena Randis' },
  { title: 'Ushuaia como puerta de entrada a la Antártida', type: 'SOLO DISTRIBUCION', price: 46000, genre: 'Geografía histórica', author: 'Autor externo' },
  { title: 'Volver a conocer el fuego', type: 'SOLO DISTRIBUCION', price: 34000, genre: 'Ensayo', author: 'Autores Varios (EdiUNC)' },
  { title: 'Trilogía Hadbrus', type: 'SOLO DISTRIBUCION', price: 50000, genre: 'Fantasía juvenil', author: 'Mari Vonzi' },
];

export const DEPOT_LOCATION_ID = 'depot-nexo';

export const SEED_LOCATIONS: Location[] = [
  {
    id: DEPOT_LOCATION_ID,
    name: 'Depósito Nexo (Store)',
    isDepot: true,
    contactName: 'Stock central Nexo Editorial',
    defaultSplit: STORE_SPLIT,
    active: true,
  },
  {
    id: 'lib-ejemplo-garcia',
    name: 'Librería Ejemplo (Centro)',
    isDepot: false,
    contactName: 'Encargado de compras',
    address: 'Reemplazar con tus librerías reales',
    defaultSplit: DEFAULT_BOOKSTORE_SPLIT,
    active: true,
  },
];

export const SEED_BOOKS: Book[] = RAW_SEED_BOOKS.map((raw) => ({
  id: slugify(raw.title),
  isbn: raw.isbn || '',
  title: raw.title,
  author: raw.author || (raw.type === 'NEXO' ? 'Nexo Editorial' : 'Autor externo'),
  type: raw.type,
  genre: raw.genre,
  price: raw.price,
  minStock: 3,
  coverUrl: raw.coverUrl,
  updatedAt: NOW,
  updatedBy: 'import@sheets',
}));

export const SEED_BALANCES: StockBalance[] = [];

export const SEED_USERS: AuthorizedUser[] = [
  {
    id: 'admin-owner',
    email: 'admin@nexoliterario.com',
    name: 'Administrador Nexo',
    role: 'admin',
    active: true,
    addedAt: NOW,
  },
];
