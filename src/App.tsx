import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ConfirmModal } from './components/common/ConfirmModal';
import { Sidebar } from './components/layout/Sidebar';
import { TopBar } from './components/layout/TopBar';
import { AboutPage } from './pages/AboutPage';
import { DeadlineAnalysisPage } from './pages/DeadlineAnalysisPage';
import { ExecutionLogsPage } from './pages/ExecutionLogsPage';
import { OverviewPage } from './pages/OverviewPage';
import { PerformanceAnalyticsPage } from './pages/PerformanceAnalyticsPage';
import { SchedulingTimelinePage } from './pages/SchedulingTimelinePage';
import { TaskMonitorPage } from './pages/TaskMonitorPage';
import { TestScenariosPage } from './pages/TestScenariosPage';
import { dataProvider, ImportResult } from './services/DataProvider';
import {
  NavPageId,
  ScenarioId,
  SchedulerDataset,
  TaskId,
} from './types/scheduler';

type BridgeStatus = 'checking' | 'online' | 'offline';

interface BridgeLatestResponse {
  available: boolean;
  sha256?: string;
  filename?: string;
  uploaded_at?: string;
  row_count?: number;
  csv_text?: string;
}

export function App(): React.ReactElement {
  const [activePage, setActivePage] = useState<NavPageId>('overview');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState<TaskId>('SENSOR');
  const [dataset, setDataset] = useState<SchedulerDataset>(() =>
    dataProvider.getActiveDataset()
  );
  const [bridgeStatus, setBridgeStatus] = useState<BridgeStatus>('checking');
  const lastBridgeHashRef = useRef<string | null>(null);

  // Poll the local QNX bridge. The bridge receives completed CSV runs from the
  // QNX VM; it does not represent a live kernel/debugger connection.
  useEffect(() => {
    let disposed = false;
    let requestInFlight = false;

    const pollBridge = async () => {
      if (requestInFlight || disposed) return;
      requestInFlight = true;

      try {
        const healthResponse = await fetch('/api/health', { cache: 'no-store' });
        if (!healthResponse.ok) {
          throw new Error(`Bridge health check failed (${healthResponse.status})`);
        }

        const latestResponse = await fetch('/api/latest', { cache: 'no-store' });
        if (!latestResponse.ok) {
          throw new Error(`Latest-log request failed (${latestResponse.status})`);
        }

        const latest = (await latestResponse.json()) as BridgeLatestResponse;
        if (disposed) return;

        setBridgeStatus('online');

        if (
          latest.available &&
          latest.csv_text &&
          latest.sha256 &&
          latest.sha256 !== lastBridgeHashRef.current
        ) {
          const importResult = dataProvider.importCSV(
            latest.csv_text,
            latest.filename ?? 'qnx_scheduler_log.csv'
          );

          // Remember even invalid payloads so the same bad upload is not
          // repeatedly re-processed every polling cycle.
          lastBridgeHashRef.current = latest.sha256;

          if (importResult.ok) {
            setDataset(importResult.dataset);
            console.info(
              `[QNX bridge] Imported ${importResult.validation.acceptedRecords} job records from ${latest.filename ?? 'QNX log'}.`
            );
          } else {
            console.error(
              `[QNX bridge] Log import failed: ${importResult.errorMessage ?? 'Validation error'}`
            );
          }
        }
      } catch (error) {
        if (!disposed) {
          setBridgeStatus('offline');
        }
        // Keep the dashboard usable with its local simulation/import controls
        // when the optional bridge process is not running.
        console.debug('[QNX bridge] Not available:', error);
      } finally {
        requestInFlight = false;
      }
    };

    void pollBridge();
    const timerId = window.setInterval(() => void pollBridge(), 2500);

    return () => {
      disposed = true;
      window.clearInterval(timerId);
    };
  }, []);
  const [pendingScenarioOverwrite, setPendingScenarioOverwrite] =
    useState<ScenarioId | null>(null);

  const taskStats = useMemo(
    () => dataProvider.getTaskStatistics(dataset),
    [dataset]
  );

  const deadlineStats = useMemo(
    () => dataProvider.getDeadlineStatistics(dataset),
    [dataset]
  );

  const handleSelectScenario = (scenario: ScenarioId) => {
    const res = dataProvider.switchSimulationScenario(scenario);
    if (res.requiresConfirmation) {
      setPendingScenarioOverwrite(scenario);
      return;
    }
    setDataset(res.dataset);
  };

  const handleConfirmOverwrite = () => {
    if (!pendingScenarioOverwrite) return;
    const res = dataProvider.switchSimulationScenario(
      pendingScenarioOverwrite,
      { confirmOverwrite: true }
    );
    setDataset(res.dataset);
    setPendingScenarioOverwrite(null);
  };

  const handleImportCSV = (text: string, fileName: string): ImportResult => {
    const result = dataProvider.importCSV(text, fileName);
    if (result.ok) {
      setDataset(result.dataset);
    }
    return result;
  };

  const handleImportJSON = (text: string, fileName: string): ImportResult => {
    const result = dataProvider.importJSON(text, fileName);
    if (result.ok) {
      setDataset(result.dataset);
    }
    return result;
  };

  const handleExportCSV = () => {
    const csv = dataProvider.exportCSV(dataset);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `qnx_scheduler_analytics_${dataset.id}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const renderPage = () => {
    switch (activePage) {
      case 'overview':
        return (
          <OverviewPage
            dataset={dataset}
            taskStats={taskStats}
            deadlineStats={deadlineStats}
            onSelectTaskForMonitor={(taskId) => setSelectedTaskId(taskId)}
            onNavigate={(page) => setActivePage(page)}
          />
        );
      case 'task-monitor':
        return (
          <TaskMonitorPage
            dataset={dataset}
            taskStats={taskStats}
            selectedTaskId={selectedTaskId}
            onSelectTask={setSelectedTaskId}
          />
        );
      case 'timeline':
        return <SchedulingTimelinePage dataset={dataset} />;
      case 'analytics':
        return (
          <PerformanceAnalyticsPage
            dataset={dataset}
            taskStats={taskStats}
            deadlineStats={deadlineStats}
          />
        );
      case 'deadline-analysis':
        return (
          <DeadlineAnalysisPage
            dataset={dataset}
            taskStats={taskStats}
            deadlineStats={deadlineStats}
          />
        );
      case 'scenarios':
        return (
          <TestScenariosPage
            dataset={dataset}
            onSelectScenario={handleSelectScenario}
          />
        );
      case 'logs':
        return (
          <ExecutionLogsPage
            dataset={dataset}
            onImportCSV={handleImportCSV}
            onImportJSON={handleImportJSON}
            onExportCSV={handleExportCSV}
          />
        );
      case 'about':
        return <AboutPage />;
    }
  };

  return (
    <div className="flex min-h-screen bg-[#070b12] text-slate-100">
      <Sidebar
        activePage={activePage}
        onSelectPage={setActivePage}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
        missedDeadlines={deadlineStats.missedDeadlines}
        operatingMode={dataset.operatingMode}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          dataset={dataset}
          bridgeStatus={bridgeStatus}
          onOpenMobileNav={() => setMobileNavOpen(true)}
        />

        <main className="flex-1 p-4 lg:p-6">{renderPage()}</main>
      </div>

      <ConfirmModal
        open={pendingScenarioOverwrite !== null}
        title="Replace Imported QNX Log Data?"
        message={`Switching to SIMULATION (${pendingScenarioOverwrite ?? ''} MODE) will replace your currently active imported execution log (${dataset.importedFileName ?? 'QNX Log'}) in the dashboard. You can always re-import the log file under Execution Logs.`}
        confirmLabel={`Switch to ${pendingScenarioOverwrite ?? ''} Simulation`}
        cancelLabel="Keep Imported QNX Log"
        onConfirm={handleConfirmOverwrite}
        onCancel={() => setPendingScenarioOverwrite(null)}
      />
    </div>
  );
}

export default App;
