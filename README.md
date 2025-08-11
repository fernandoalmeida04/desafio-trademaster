# Sistema de Inventário em Tempo Real

Este é um sistema foi desenvolvido para o teste de desenvolvedor backend da empresa trademaster. Sua principal utilização é processar eventos de inventário de e-commerce usando NestJS, RabbitMQ e PostgreSQL. A ideia central é conseguir lidar com alto volume de transações sem perder performance.

## O que o sistema faz

Basicamente, o sistema processa diferentes tipos de eventos que afetam o estoque:

- **Vendas** - quando alguém compra algo, o estoque diminui
- **Reposição** - quando chegam novos produtos 
- **Ajustes** - quando precisa corrigir o estoque manualmente
- **Devoluções** - quando produtos voltam pro estoque
- **Avarias** - quando produtos são perdidos/danificados

## Por que usei RabbitMQ e processamento em lote?

**RabbitMQ** porque em e-commerce você não pode perder uma venda por falha de sistema. Com mensageria, se algo falha, a mensagem fica na fila até conseguir processar. Além disso:
- As filas são duráveis (sobrevivem a restart)
- Tem sistema de retry automático
- Dead Letter Queue pra lidar com mensagens problemáticas

**Processamento em lote** porque quando você tem muitos eventos simultâneos (Black Friday, por exemplo), processar um por vez é ineficiente. Juntando em lotes:
- Menos calls no banco de dados
- Melhor throughput geral 
- Controle do load no sistema

## Arquitetura

O fluxo é bem direto:

```
[API REST] → [RabbitMQ] → [Batch Processor] → [Event Processor] → [PostgreSQL]
```

1. **API Layer** - recebe requests HTTP
2. **Message Queue** - RabbitMQ pra garantir que nada se perde
3. **Batch Processing** - agrupa eventos em lotes 
4. **Event Processing** - processa cada tipo de evento
5. **Database** - PostgreSQL com TypeORM

### Como funciona na prática

1. API recebe um evento (venda, reposição, etc)
2. Evento vai pro RabbitMQ
3. Consumer pega eventos da fila e junta em lotes
4. Lotes são processados em paralelo (mas controlado)
5. Resultados salvos no banco
6. Logs e métricas são gerados

## Design Patterns usados

Usei 3 patterns principais:

**1. Singleton (RabbitMQService)**
Uma única conexão com RabbitMQ pra toda aplicação. Faz sentido porque conexão é cara e você não quer ficar abrindo/fechando.

**2. Strategy (EventProcessorService)** 
Cada tipo de evento tem sua lógica específica. Venda diminui estoque, reposição aumenta, etc. Com Strategy, posso adicionar novos tipos sem quebrar o que já existe.

**3. Observer (EventConsumerService)**
O consumer "observa" a fila RabbitMQ e reage quando chegam eventos. Isso desacopla quem produz eventos de quem processa.

## Como rodar

### Você vai precisar de:
- Docker e Docker Compose instalados
- Pelo menos 4GB de RAM livre
- Portas 3000, 5432, 5672, 15672 disponíveis

### Subindo o sistema

```bash
# Clone o projeto
git clone <repo-url>
cd desafio-trademaster

# Suba tudo com Docker
docker-compose up -d

# Aguarde uns 2 minutos para tudo subir...

# Teste se funcionou
curl http://localhost:3000/api/health
```

Se quiser ver os logs:
```bash
docker-compose logs -f app
```

### Testando a API

**Criar um produto:**
```bash
curl -X POST http://localhost:3000/api/inventory \
  -H "Content-Type: application/json" \
  -d '{
    "sku": "NOTEBOOK-001",
    "name": "Notebook Gamer",
    "price": 2500.00,
    "quantity": 10,
    "minimumStock": 2
  }'
```

**Registrar uma venda:**
```bash
curl -X POST http://localhost:3000/api/events \
  -H "Content-Type: application/json" \
  -d '{
    "productSku": "NOTEBOOK-001",
    "eventType": "sale",
    "quantity": 2,
    "orderId": "12345"
  }'
```

**Ver estatísticas:**
```bash
curl http://localhost:3000/api/inventory/statistics
curl http://localhost:3000/api/events/statistics
```

O RabbitMQ Management fica em http://localhost:15672 (guest/guest) se quiser espiar as filas.

## Testes

Tem alguns testes unitários pros principais serviços:

```bash
# Rodar testes dentro do container
docker exec -it inventory-app npm test

# Com coverage
docker exec -it inventory-app npm run test:cov
```

Pra testar carga, você pode criar vários eventos de uma vez:
```bash
# Simular 50 vendas simultâneas
for i in {1..50}; do
  curl -X POST http://localhost:3000/api/events \
    -H "Content-Type: application/json" \
    -d '{"productSku":"NOTEBOOK-001","eventType":"sale","quantity":1}' &
done
```

## Decisões técnicas importantes

**Por que processamento em lote híbrido?**
Não é 100% tempo real nem 100% batch. Os lotes são pequenos (100 eventos max) e com timeout baixo (5s). Então você ganha eficiência do batch mas mantém latência baixa.

**Por que eventual consistency?**
Em e-commerce, melhor ter o sistema funcionando com pequenas inconsistências temporárias do que travado por locks. O sistema se auto-corrige rapidamente.

**Por que validar no processamento e não na API?**
A API aceita qualquer evento válido e joga na fila. Se der erro (produto não existe, estoque insuficiente), falha de forma controlada com retry. Isso evita que a API trave por problemas de banco.

**TypeORM synchronize = true?**
Só em desenvolvimento. Em produção seria migration manual por segurança.

## Configurações importantes

As principais variáveis de ambiente:

```env
# Tamanho do lote e timeout
BATCH_SIZE=100
BATCH_TIMEOUT_MS=5000

# Retry policy  
MAX_RETRY_ATTEMPTS=3
RETRY_DELAY_MS=1000

# Database
DATABASE_HOST=postgres
DATABASE_PASSWORD=postgres123

# RabbitMQ
RABBITMQ_URL=amqp://guest:guest@rabbitmq:5672
```

Para produção, mudaria algumas coisas:
- Batch menor (50) e timeout menor (3s) pra latência melhor
- Retry com mais tentativas e exponential backoff
- Log level em warn/error
- Senhas seguras
- Health checks mais robustos

## Limitações atuais

**Algumas coisas que melhoraria com mais tempo:**

- Não tem autenticação nos endpoints (seria JWT)
- Transações poderiam ser mais robustas no batch processing
- Cache seria útil pras consultas de estatísticas
- Métricas mais detalhadas (Prometheus seria ideal)
- Testes de integração mais completos

**Trade-offs que fiz conscientemente:**
- Eventual consistency ao invés de strong consistency (melhor performance)
- Validação no processamento ao invés da API (evita travamento)
- TypeORM synchronize=true em dev (facilita, mas não recomendado em prod)

## Estrutura do projeto

```
src/
├── api/                 # Controllers REST
├── batch-processing/    # Lógica de lotes
├── database/           # Config do banco  
├── events/             # Eventos e processamento
├── inventory/          # Lógica de inventário
└── rabbitmq/           # Config mensageria
```
