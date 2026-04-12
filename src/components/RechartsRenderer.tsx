import { memo } from 'react';
import { 
  BarChart, Bar, LineChart, Line, AreaChart, Area, PieChart, Pie, 
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, Cell
} from 'recharts';

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];

export const RechartsRenderer = memo(function RechartsRenderer({ config: rawConfig }: { config: any }) {
  if (!rawConfig) return null;
  
  // Handle optional 'config' wrapper
  let config = rawConfig.config && rawConfig.data ? rawConfig : (rawConfig.config || rawConfig);
  let { data } = config;
  if (!data || !Array.isArray(data)) return null;

  // RESILIENCE: Detect and transform "series-first" data (e.g., [{name: "A", values: [1,2,3]}])
  if (data.length > 0 && data[0].values && Array.isArray(data[0].values)) {
    const transformed: any[] = [];
    const maxLen = Math.max(...data.map((s: any) => s.values.length));
    for (let i = 0; i < maxLen; i++) {
      const row: any = { name: i };
      data.forEach((s: any) => {
        row[s.name || s.key || "value"] = s.values[i];
      });
      transformed.push(row);
    }
    data = transformed;
    config = { ...config, data, xAxis: "name", yAxis: undefined, series: undefined };
  }

  // Normalize type
  const rawType = (config.type || "").toLowerCase();
  let type = "BarChart";
  if (rawType.includes("line")) type = "LineChart";
  else if (rawType.includes("area")) type = "AreaChart";
  else if (rawType.includes("pie")) type = "PieChart";
  else if (rawType.includes("scatter")) type = "ScatterChart";
  else if (rawType.includes("bar")) type = "BarChart";

  const { xAxis, yAxis, series } = config; 
  
  // LIFTED SCOPE: Detect keys for series vs axis
  const fallbackXAxis = data[0] ? Object.keys(data[0]).find(k => ["name", "label", "category", "axis", "date", "year", "month"].includes(k.toLowerCase())) || Object.keys(data[0])[0] : "name";
  const xKey = xAxis || fallbackXAxis;
  const yKey = yAxis || (data[0] ? Object.keys(data[0]).find(k => k !== xKey) : "value") || "value";

  const renderSeries = () => {
    if (series && Array.isArray(series)) {
      return series.map((s: any, i: number) => {
        if (type === "BarChart") return <Bar key={s.key} dataKey={s.key} name={s.name || s.key} fill={s.fill || COLORS[i % COLORS.length]} />;
        if (type === "LineChart") return <Line key={s.key} type="monotone" dataKey={s.key} name={s.name || s.key} stroke={s.fill || COLORS[i % COLORS.length]} />;
        if (type === "AreaChart") return <Area key={s.key} type="monotone" dataKey={s.key} name={s.name || s.key} fill={s.fill || COLORS[i % COLORS.length]} stroke={s.fill || COLORS[i % COLORS.length]} />;
        return null;
      });
    } else {
      if (type === "BarChart") return <Bar dataKey={yKey} fill={COLORS[0]} />;
      if (type === "LineChart") return <Line type="monotone" dataKey={yKey} stroke={COLORS[0]} />;
      if (type === "AreaChart") return <Area type="monotone" dataKey={yKey} fill={COLORS[0]} stroke={COLORS[0]} />;
      if (type === "PieChart") return (
        <Pie data={data} dataKey={yKey} nameKey={xKey} cx="50%" cy="50%" outerRadius={80} fill="#8884d8" label>
          {data.map((entry: any, index: number) => (
            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
          ))}
        </Pie>
      );
    }
    return null;
  };

  const commonProps = { data, margin: { top: 10, right: 30, left: 10, bottom: 0 } };

  return (
    <div className="w-full h-80 my-6 bg-card border border-border rounded-xl p-4 shadow-sm relative z-10 hover:shadow-md transition-shadow">
      {config.title && <h3 className="text-xs font-bold mb-2 uppercase tracking-tight text-muted-foreground">{config.title}</h3>}
      <ResponsiveContainer width="100%" height="90%">
        {type === "BarChart" ? (
          <BarChart {...commonProps}>
            <CartesianGrid strokeDasharray="3 3" opacity={0.1} />
            <XAxis dataKey={xKey} fontSize={10} tickMargin={10} />
            <YAxis fontSize={10} />
            <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid hsl(var(--border))', background: 'hsl(var(--card))', color: 'hsl(var(--foreground))', fontSize: '11px' }} />
            <Legend wrapperStyle={{ fontSize: '10px', paddingTop: '10px' }} />
            {renderSeries()}
          </BarChart>
        ) : type === "LineChart" ? (
          <LineChart {...commonProps}>
            <CartesianGrid strokeDasharray="3 3" opacity={0.1} />
            <XAxis dataKey={xKey} fontSize={10} tickMargin={10} />
            <YAxis fontSize={10} />
            <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid hsl(var(--border))', background: 'hsl(var(--card))', color: 'hsl(var(--foreground))', fontSize: '11px' }} />
            <Legend wrapperStyle={{ fontSize: '10px', paddingTop: '10px' }} />
            {renderSeries()}
          </LineChart>
        ) : type === "AreaChart" ? (
          <AreaChart {...commonProps}>
            <CartesianGrid strokeDasharray="3 3" opacity={0.1} />
            <XAxis dataKey={xKey} fontSize={10} tickMargin={10} />
            <YAxis fontSize={10} />
            <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid hsl(var(--border))', background: 'hsl(var(--card))', color: 'hsl(var(--foreground))', fontSize: '11px' }} />
            <Legend wrapperStyle={{ fontSize: '10px', paddingTop: '10px' }} />
            {renderSeries()}
          </AreaChart>
        ) : type === "PieChart" ? (
          <PieChart margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
            <Tooltip contentStyle={{ borderRadius: '8px', border: '1px solid hsl(var(--border))', background: 'hsl(var(--card))', color: 'hsl(var(--foreground))', fontSize: '11px' }} />
            <Legend wrapperStyle={{ fontSize: '10px' }} />
            {renderSeries()}
          </PieChart>
        ) : (
          <div className="flex items-center justify-center h-full text-sm text-muted-foreground">Unsupported: {rawType}</div>
        )}
      </ResponsiveContainer>
    </div>
  );
});
