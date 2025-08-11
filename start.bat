@echo off
echo =====================================
echo  Sistema de Inventario - TradeMaster
echo =====================================
echo.

echo Iniciando servicos com Docker Compose...
docker-compose up -d

echo.
echo Aguardando servicos iniciarem (30 segundos)...
timeout /t 30 /nobreak > nul

echo.
echo Verificando status dos servicos...
docker-compose ps

echo.
echo =====================================
echo  Sistema iniciado com sucesso!
echo =====================================
echo.
echo API disponivel em: http://localhost:3000
echo RabbitMQ Management: http://localhost:15672
echo.
echo Para verificar health:
echo curl http://localhost:3000/api/health
echo.
echo Para ver logs:
echo docker-compose logs -f app
echo.
echo Para parar o sistema:
echo docker-compose down
echo.
pause
