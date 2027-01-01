// Estimativa aproximada do percentual de gordura a partir do perfil.
// NÃO substitui uma medição (bioimpedância, dobras, DEXA): é só uma referência.
//
// - Deurenberg (1991), usa IMC, idade e sexo:
//     gordura% = 1,20 × IMC + 0,23 × idade − 10,8 × (1 se homem, 0 se mulher) − 5,4
// - RFM, Relative Fat Mass (Woolcott e Bergman, 2018), usa altura e cintura:
//     gordura% = 64 − 20 × (altura ÷ cintura) + 12 × (1 se mulher, 0 se homem)
// Com cintura informada, a estimativa é a média das duas. Sem cintura, só a primeira.

export function idadeEm(nascimento, data) {
  const n = new Date(nascimento + 'T00:00:00'), d = new Date((data || new Date().toISOString().slice(0, 10)) + 'T00:00:00');
  if (isNaN(n) || isNaN(d)) return null;
  let a = d.getFullYear() - n.getFullYear();
  if (d.getMonth() < n.getMonth() || (d.getMonth() === n.getMonth() && d.getDate() < n.getDate())) a--;
  return a;
}

// sexo: 'M' | 'F'; altura e cintura em cm; peso em kg; nascimento e data em 'AAAA-MM-DD'.
// Devolve { valor, fontes } ou null quando não dá para estimar (faltam dados, ou menos de 18 anos).
export function estimarGordura({ sexo, altura, nascimento, peso, cintura, data }) {
  if ((sexo !== 'M' && sexo !== 'F') || !(altura > 0) || !nascimento || !(peso > 0)) return null;
  const idade = idadeEm(nascimento, data);
  if (idade == null || idade < 18 || idade > 100) return null;
  const imc = peso / (altura / 100) ** 2;
  const homem = sexo === 'M' ? 1 : 0;
  let valor = 1.2 * imc + 0.23 * idade - 10.8 * homem - 5.4;
  const fontes = ['IMC', 'idade'];
  if (cintura > 0) {
    const rfm = 64 - 20 * (altura / cintura) + 12 * (1 - homem);
    valor = (valor + rfm) / 2;
    fontes.push('cintura');
  }
  valor = Math.min(60, Math.max(5, valor)); // evita números absurdos
  return { valor: Math.round(valor * 10) / 10, fontes };
}
