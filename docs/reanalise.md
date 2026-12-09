# Controle Finanças — Reanálise e decisões de produto

Data: 08/12/2026. Base: Central Financeira (artefato no claude.ai) e o canvas de telas.

## 1. O que o mercado faz de melhor

| App | O que é excelente | O que trazemos |
|---|---|---|
| Organizze | Interface limpa: mostra "para onde o dinheiro está indo" sem excesso | Tela inicial com 1 frase-resumo + 3 números; o resto a um toque |
| Mobills | Completo: cartões, orçamento, metas, bloqueio por senha | Cartão de crédito como conta, orçamento por categoria, ocultar valores |
| Mobills / Organizze | Lançamento automático por notificação/SMS do banco | Fica para a versão nativa (exige permissão Android); v1 usa Open Finance + OFX |
| YNAB | Dar destino a cada real antes de gastar | "Livre até o fim do mês" = saldo + a receber − a pagar até o último dia |
| Copilot Money | Design mais polido, revisão rápida de transações importadas | Fila "Revisar importados" com 1 toque para confirmar |
| Monarch | Visão de vários donos do dinheiro no mesmo app, Android | Titulares (PF + empresas) com cor própria e filtro único |
| Conta Azul / Nibo | Fluxo de caixa projetado e DRE simples para PJ | Fluxo de 90 dias e resultado do mês por empresa |
| Minhas Economias | Gratuito e leve | Zero dependências, funciona offline, abre instantâneo |

Fontes: [Mobills – 11 melhores apps 2026](https://www.mobills.com.br/blog/apps-de-controle-financeiro/), [Serasa – apps de controle financeiro](https://www.serasa.com.br/ensina/suas-economias/aplicativo-controle-financeiro), [Canaltech – Organizze ou Mobills](https://canaltech.com.br/apps/organizze-ou-mobills-qual-aplicativo-melhor-para-controlar-gastos/), [InvestorMint – YNAB vs Monarch vs Copilot](https://investormint.com/software-tools/ynab-vs-monarch-vs-copilot-budgeting-app), [Copilot vs YNAB](https://www.copilot.money/compare/ynab), [WalletHub](https://wallethub.com/edu/b/ynab-vs-monarch-vs-copilot-vs-wallethub/150687).

## 2. O que muda em relação à Central Financeira

**Mais leve**
- Sem fontes externas (fonte do sistema), sem frameworks, sem servidor para os dados: abre offline em menos de 1 s.
- Tema claro e escuro automáticos (segue o celular).
- 5 abas no máximo: Início · Extrato · (+) · Relatórios · Mais.

**Mais intuitivo**
- Lançamento rápido em 3 toques: valor primeiro (teclado numérico), categoria sugerida pela descrição já usada, "Hoje/Ontem".
- Despesa · Receita · Transferência — transferência entre titulares (pró-labore, distribuição de lucros, aporte) não conta como gasto.
- Funil de fases (A atender → NF) passa a ser opcional ("Etapa", em Mais detalhes) — útil para quem presta serviço, invisível para os demais.
- Conciliação vira "Revisar importados": o app já propõe o par de mesmo valor; você confirma, cria novo ou ignora.
- Alerta PF × PJ automático: categoria pessoal paga por conta de empresa (ou o contrário) → resolver em 1 toque.
- Manchete com o achado do dia: "Sobram R$ X até 31/12", "3 contas atrasadas somam R$ Y" ou "Empresa B fica no vermelho em 19/01".

**Para virar produto (Play Store, outros clientes)**
- Marca neutra "Controle Finanças"; cada pessoa cadastra os próprios titulares, contas e categorias no primeiro uso (3 passos).
- Dados só no aparelho (IndexedDB) + backup/restauração em arquivo e exportação CSV.
- Open Finance por um servidor mínimo (só repassa a conexão, não guarda dados) — ver `servidor-openfinance/`.

## 3. Fica para depois (v1.1+)
- Bloqueio por biometria, notificações agendadas de vencimento, leitura de notificações do banco (exigem app nativo).
- Sincronização em nuvem entre aparelhos (exige conta, servidor e LGPD).
- Anexar comprovante (foto/PDF).
- Sugestão de baixas por IA (dependia do Claude dentro do artefato).
