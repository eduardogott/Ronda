/**
 * Carregador e núcleo só na pt.wiki: os endereços dos arquivos, dos temas e do
 * "Atualizar o Ronda" são relativos ao wiki aberto, e em outros wikis o mesmo título
 * pode cair no domínio principal, que qualquer pessoa pode criar.
 */
'use strict';

const test = require( 'node:test' );
const assert = require( 'node:assert' );
const fs = require( 'fs' );
const path = require( 'path' );
const { JSDOM } = require( 'jsdom' );
const { criar } = require( './ambiente' );

const SRC = process.env.RONDA_SRC || path.join( __dirname, '..', 'src' );
const HELPERS = [ 'Ronda-catalogo.js', 'Ronda-patrulha.js', 'Ronda-paginas.js', 'Ronda-admin.js' ];

/** Janela com jQuery e um mw mínimo que registra todo pedido de arquivo */
function janela( dbname ) {
	const dom = new JSDOM( '<!doctype html><html><body></body></html>', { runScripts: 'outside-only', url: 'https://exemplo.org/wiki/Teste' } );
	const w = dom.window;
	const pedidos = [];
	const executados = [];

	w.eval( fs.readFileSync( require.resolve( 'jquery/dist/jquery.js' ), 'utf8' ) );
	const $ = w.jQuery;

	$.ajax = function ( o ) {
		pedidos.push( o.url );
		return $.Deferred().resolve( 'void 0;' ).promise();
	};
	$.globalEval = function ( code ) {
		executados.push( code );
	};
	w.mw = {
		config: { get: ( k ) => ( { wgDBname: dbname, wgScript: '/w/index.php' } )[ k ] },
		loader: {
			using: () => $.Deferred().resolve().promise(),
			load: ( url ) => {
				pedidos.push( url );
			}
		}
	};
	w.console.log = () => {};
	w.console.error = () => {};
	return { w: w, pedidos: pedidos, executados: executados };
}

function carregador( w ) {
	w.eval( fs.readFileSync( path.join( SRC, 'Ronda-loader.js' ), 'utf8' ) );
}

for ( const db of [ 'enwiki', 'metawiki', 'commonswiki', 'eswiki', 'ptwiktionary' ] ) {
	test( 'Carregador em ' + db + ': não pede nem executa nada', () => {
		const j = janela( db );

		carregador( j.w );
		assert.deepStrictEqual( j.pedidos, [] );
		assert.deepStrictEqual( j.executados, [] );
		assert.strictEqual( j.w.rondaLoaderStarted, undefined );
	} );
}

test( 'Carregador na pt.wiki: pede os arquivos de Usuário:Little Sunshine/Scripts/', async () => {
	const j = janela( 'ptwiki' );

	carregador( j.w );
	await new Promise( ( ok ) => setTimeout( ok, 30 ) );
	assert.ok( j.pedidos.length >= 7 );
	j.pedidos.forEach( ( u ) => {
		assert.match( decodeURIComponent( u.replace( /\+/g, ' ' ) ), /^\/w\/index\.php\?title=Usuário:Little Sunshine\/Scripts\/Ronda[\w.-]*\.(js|css)&/ );
	} );
	assert.ok( j.executados.length >= 2 );
} );

test( 'Núcleo fora da pt.wiki: não monta nada, e os demais arquivos também param', () => {
	const j = janela( 'enwiki' );

	j.w.eval( fs.readFileSync( path.join( SRC, 'Ronda-mensagens.js' ), 'utf8' ) );
	j.w.eval( fs.readFileSync( path.join( SRC, 'Ronda-core.js' ), 'utf8' ) );
	assert.strictEqual( j.w.ronda.offsite, true );
	assert.strictEqual( j.w.ronda.version, undefined );
	HELPERS.forEach( ( f ) => j.w.eval( fs.readFileSync( path.join( SRC, f ), 'utf8' ) ) );
	assert.deepStrictEqual( Object.keys( j.w.ronda ).sort(), [ 'duplicate', 'offsite' ] );
	assert.deepStrictEqual( j.pedidos, [] );
} );

test( 'Núcleo na pt.wiki: tema e "Atualizar o Ronda" usam o wiki aberto', () => {
	const a = criar();

	a.ronda.refreshUrls().forEach( ( u ) => {
		assert.match( decodeURIComponent( u.replace( /\+/g, ' ' ) ), /title=Usuário:Little Sunshine\/Scripts\// );
	} );
	assert.strictEqual( a.ronda.offsite, undefined );
} );
