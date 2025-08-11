# TODOs e Melhorias

## Coisas que faria diferente em produção

### Segurança
- [ ] Implementar autenticação JWT nos endpoints
- [ ] Rate limiting na API
- [ ] Validação mais rigorosa dos inputs
- [ ] Senhas do banco via secrets, não env vars

### Performance  
- [ ] Cache Redis pra consultas frequentes
- [ ] Índices otimizados no banco (já tem alguns básicos)
- [ ] Connection pooling configurado adequadamente
- [ ] Compressão nas responses da API

### Observabilidade
- [ ] Métricas com Prometheus/Grafana
- [ ] Tracing distribuído (Jaeger/Zipkin)
- [ ] Alertas pra estoque crítico
- [ ] Dashboard pro time de ops

### Arquitetura
- [ ] Separar read/write models (CQRS seria overkill aqui?)
- [ ] Event sourcing pra auditoria completa
- [ ] API Gateway na frente
- [ ] Service mesh se crescer muito

## Bugs conhecidos (que não tive tempo de arrumar)

- Se o RabbitMQ cair durante processamento de lote, alguns eventos podem ficar "perdidos" até restart
- Não tem transaction no batch processing (se falhar no meio, fica inconsistente)
- Health check poderia ser mais específico (teste de escrita no banco, etc)

## Configurações que mudaria por ambiente

### Development
```
BATCH_SIZE=10  # Menor pra testar mais rápido
BATCH_TIMEOUT_MS=2000
LOG_LEVEL=debug
```

### Staging  
```
BATCH_SIZE=50  
BATCH_TIMEOUT_MS=3000
LOG_LEVEL=info
# Usar dados fake mas volume real
```

### Production
```
BATCH_SIZE=200  # Maior pra eficiência
BATCH_TIMEOUT_MS=5000  
LOG_LEVEL=warn
# Backup automático
# Réplicas do banco
```

## Dúvidas que tive durante o desenvolvimento

1. **Tamanho do lote**: Comecei com 100, mas talvez 50 seja melhor balanço entre latência e throughput?

2. **Transações**: Pensei em fazer transação por lote inteiro, mas se um evento falha, rollback de tudo pode ser ruim. Preferi falha isolada.

3. **Eventual consistency**: Em e-commerce, talvez seja melhor ter pequenas inconsistências temporárias do que lock tudo. Mas dependeria do negócio.

4. **TypeORM vs raw SQL**: TypeORM facilita desenvolvimento, mas queries complexas ficam meio feias. Em produção talvez migraria partes críticas pra SQL puro.

## Se fosse crescer o projeto

1. **Múltiplos tipos de produto**: Hoje tudo é produto genérico, mas e-commerce real tem categorias, variações, etc.

2. **Reserva de estoque**: Quando começa checkout, deveria reservar por X minutos.

3. **Estoque distribuído**: Múltiplos warehouses, cada um com seu estoque.

4. **Machine learning**: Preditivo pra reposição automática baseado em histórico.

5. **Integração externa**: ERP, fornecedores, marketplaces, etc.

## Lessons learned

- Dependência circular entre BatchProcessing e EventConsumer foi chato de resolver. Próxima vez pensaria melhor na arquitetura.
- Docker compose é prático pra desenvolvimento, mas K8s seria necessário em prod.
- Logs estruturados são MUITO importantes pra debug de sistemas assíncronos.
- Testes de carga revelaram que 10 eventos em paralelo é um bom limite pro hardware que tenho.
