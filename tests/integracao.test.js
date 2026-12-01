'use strict';

/*
 * Integração com outras ferramentas (Atalaia): barra montada num contêiner para o
 * contexto de outra página, módulos registrados depois da barra pronta e páginas
 * hospedeiras (Especial:Página em branco/Atalaia), onde a barra não vai para o topo.
 */
const test = require( 'node:test' );
const assert = require( 'node:assert' );
const { criar } = require( './ambiente.js' );

function botoes( $, $raiz ) {
	return $raiz.find( '.ronda-btn' ).map( function () {
		return this.className.match( /ronda-btn-([a-z]+)/ )[ 1 ];
	} ).get().join( ' ' );
}

test( 'contextFor monta um contexto de diff para qualquer página', () => {
	const { ronda } = criar( { rights: [ 'edit', 'rollback' ] } );
	const ctx = ronda.contextFor( { page: 'Usuário(a):Fulano/Teste', ns: 2, oldId: 10, newId: 11, user: '1.2.3.4' } );

	assert.strictEqual( ctx.type, 'diff' );
	assert.strictEqual( ctx.title, 'Fulano/Teste' );
	assert.strictEqual( ctx.oldId, 10 );
	assert.strictEqual( ctx.targetUser, '1.2.3.4' );
	assert.ok( ctx.rights.indexOf( 'rollback' ) !== -1 );
} );

test( 'mountToolbar: barra dentro do contêiner, com os módulos do diff; montar de novo substitui', () => {
	const { ronda, $ } = criar( { rights: [ 'edit', 'rollback' ] } );
	const $c = $( '<div id="hospede"></div>' ).appendTo( 'body' );

	ronda.mountToolbar( $c, ronda.contextFor( { page: 'Brasil', ns: 0, oldId: 10, newId: 11, user: '1.2.3.4' } ) );
	assert.strictEqual( $( '#ronda-toolbar' ).length, 1 );
	assert.strictEqual( $c.children( '#ronda-toolbar' ).length, 1 );
	assert.ok( $c.find( '#ronda-toolbar' ).hasClass( 'ronda-mounted' ) );
	assert.match( botoes( $, $c ), /reverter/ );
	assert.match( botoes( $, $c ), /avisar/ );
	assert.strictEqual( ronda.ctx.page, 'Brasil' );

	// Outra edição, de uma página nova (sem versão anterior): sem Reverter
	ronda.mountToolbar( $c, ronda.contextFor( { page: 'Portugal', ns: 0, newId: 20, user: '1.2.3.4' } ) );
	assert.strictEqual( $( '#ronda-toolbar' ).length, 1 );
	assert.doesNotMatch( botoes( $, $c ), /reverter/ );
	assert.strictEqual( ronda.ctx.page, 'Portugal' );
} );

test( 'módulo registrado depois da barra pronta aparece sem recarregar', () => {
	const { ronda, $ } = criar( { rights: [ 'edit' ] } );
	const $c = $( '<div></div>' ).appendTo( 'body' );
	let abriu = null;

	ronda.mountToolbar( $c, ronda.contextFor( { page: 'Brasil', ns: 0, oldId: 10, newId: 11, user: '1.2.3.4' } ) );
	ronda.barReady = true;
	ronda.registerModule( {
		id: 'atalaia',
		label: 'Atalaia',
		order: 95,
		isAvailable: () => true,
		open: ( ctx ) => {
			abriu = ctx;
		}
	} );
	const $b = $c.find( '.ronda-btn-atalaia' );

	assert.strictEqual( $b.length, 1 );
	$b.trigger( 'click' );
	assert.strictEqual( abriu.page, 'Brasil' );
} );

test( 'refreshToolbar mantém o nome, os selos e os painéis abertos', () => {
	const { ronda, $ } = criar( { rights: [ 'edit' ], rondaConfig: { dryRun: true } } );
	const $c = $( '<div></div>' ).appendTo( 'body' );

	ronda.mountToolbar( $c, ronda.contextFor( { page: 'Brasil', ns: 0, oldId: 10, newId: 11, user: '1.2.3.4' } ) );
	assert.strictEqual( $c.find( '.ronda-dry' ).length, 1 );
	ronda.ui.togglePanel( 'teste', ( $p ) => $p.text( 'painel' ) );
	// Fora de um contêiner, a atualização só troca os grupos de botões
	$c.find( '#ronda-toolbar' ).appendTo( 'body' );
	$c.remove();
	ronda.refreshToolbar();
	const $bar = $( '#ronda-toolbar' );

	assert.strictEqual( $bar.find( '.ronda-brand' ).length, 1 );
	assert.strictEqual( $bar.find( '.ronda-userpanel' ).text(), 'painel' );
	assert.strictEqual( $bar.children( '.ronda-toolbar-group' ).length >= 1, true );
	// Os grupos ficam antes dos painéis
	assert.ok( $bar.children().index( $bar.children( '.ronda-toolbar-group' ).last() ) < $bar.children().index( $bar.children( '.ronda-userpanel' ) ) );
} );

test( 'página hospedeira: Especial:Página em branco/Atalaia', () => {
	const fora = criar();

	assert.strictEqual( fora.ronda.isHostPage(), false );

	const { ronda } = criar( { config: { wgNamespaceNumber: -1, wgCanonicalSpecialPageName: 'Blankpage', wgTitle: 'Página em branco/Atalaia' } } );

	assert.strictEqual( ronda.isHostPage(), true );
	// Sem contêiner montado, a atualização não põe a barra no topo
	assert.strictEqual( ronda.refreshToolbar(), null );
} );
