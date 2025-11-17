import { useState, useEffect } from 'react'
import './RanksVisualizationPage.css'

interface RankRelation {
  id: string
  fromEntity: {
    id: string
    name: string
    values: {
      nodes: Array<{
        string?: string
        property: {
          name: string
        }
      }>
    }
  }
  toEntity: {
    id: string
    name: string
  }
  entity: {
    values: {
      nodes: Array<{
        number?: string
        property: {
          name: string
        }
      }>
    }
    createdAt: string
  }
}

interface GraphQLResponse {
  data: {
    relations: RankRelation[]
  }
}

interface RankItem {
  id: string
  name: string
  score: number
  createdAt: string
}

interface RankList {
  id: string
  name: string
  items: RankItem[]
}

const GRAPHQL_ENDPOINT = 'http://localhost:3000/graphql'

const RANKS_QUERY = `
query GetRanks {
  relations(
    filter: {fromEntity: {values: {some: {propertyId: {is: "bafdbdc9-2576-40e7-beca-06bdbf99a198"}}}}}
  ) {
    id
    fromEntity {
      id
      name
      values {
        nodes {
          string
          property {
            name
          }
        }
      }
    }
    toEntity {
      id
      name
    }
    entity {
      values {
        nodes {
          number
          property {
            name
          }
        }
      }
      createdAt
    }
  }
}
`

interface RanksVisualizationPageProps {
  onBack?: () => void
}

export default function RanksVisualizationPage({ onBack }: RanksVisualizationPageProps) {
  const [rankLists, setRankLists] = useState<RankList[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [selectedRankList, setSelectedRankList] = useState<string | null>(null)

  useEffect(() => {
    fetchRanks(false)
    
    // Set up auto-refresh every 1 second
    const intervalId = setInterval(() => {
      fetchRanks(true)
    }, 1000)
    
    // Clean up interval on component unmount
    return () => clearInterval(intervalId)
  }, [])

  const fetchRanks = async (autoRefresh: boolean = false) => {
    try {
      // Only show loading spinner for initial load or manual refresh
      if (!autoRefresh) {
        setLoading(true)
      }
      setError(null)

      const response = await fetch(GRAPHQL_ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          query: RANKS_QUERY,
        }),
      })

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`)
      }

      const result: GraphQLResponse = await response.json()
      
      // Process the relations into rank lists
      const rankListsMap = new Map<string, RankList>()
      
      result.data.relations.forEach((relation) => {
        const listId = relation.fromEntity.id
        const listName = relation.fromEntity.name
        
        // Extract score from the relation entity
        const scoreNode = relation.entity.values.nodes.find(
          (node) => node.property.name === 'score'
        )
        const score = scoreNode?.number ? parseFloat(scoreNode.number) : 0
        const createdAt = relation.entity.createdAt
        
        // Get or create rank list
        if (!rankListsMap.has(listId)) {
          rankListsMap.set(listId, {
            id: listId,
            name: listName,
            items: [],
          })
        }
        
        // Add item to rank list
        rankListsMap.get(listId)!.items.push({
          id: relation.toEntity.id,
          name: relation.toEntity.name,
          score,
          createdAt,
        })
      })
      
      // Sort items within each rank list by score (highest to lowest)
      const processedRankLists = Array.from(rankListsMap.values()).map((list) => ({
        ...list,
        items: list.items.sort((a, b) => b.score - a.score),
      }))
      
      // Sort rank lists by most recent item creation date (newest first)
      processedRankLists.sort((a, b) => {
        const aLatestDate = Math.max(...a.items.map(item => new Date(item.createdAt).getTime()))
        const bLatestDate = Math.max(...b.items.map(item => new Date(item.createdAt).getTime()))
        return bLatestDate - aLatestDate
      })
      
      setRankLists(processedRankLists)
    } catch (err) {
      console.error('Error fetching ranks:', err)
      setError(err instanceof Error ? err.message : 'Failed to fetch ranks')
    } finally {
      setLoading(false)
    }
  }

  const selectedList = selectedRankList 
    ? rankLists.find((list) => list.id === selectedRankList)
    : null

  return (
    <div className="ranks-visualization-page">
      {onBack && (
        <button className="back-to-home-button" onClick={onBack}>
          ← Back to Home
        </button>
      )}
      <div className="ranks-header">
        <div>
          <h1>📊 Rank Visualizations</h1>
          <p className="auto-refresh-indicator">🔴 Auto-refreshing every second</p>
        </div>
        <button onClick={() => fetchRanks(false)} className="refresh-button" disabled={loading}>
          {loading ? '🔄 Loading...' : '🔄 Refresh Now'}
        </button>
      </div>

      {error && (
        <div className="error-message">
          <span>❌ Error: {error}</span>
          <button onClick={() => fetchRanks(false)}>Retry</button>
        </div>
      )}

      {loading && !rankLists.length && (
        <div className="loading-message">
          <div className="spinner"></div>
          <p>Loading ranks from database...</p>
        </div>
      )}

      {!loading && !error && rankLists.length === 0 && (
        <div className="empty-message">
          <p>No ranks found in the database.</p>
          <p className="hint">Create some rankings first to see them here!</p>
        </div>
      )}

      {rankLists.length > 0 && !selectedList && (
        <div className="rank-lists-grid">
          {rankLists.map((list) => (
            <div 
              key={list.id} 
              className="rank-list-card"
              onClick={() => setSelectedRankList(list.id)}
            >
              <div className="rank-list-header">
                <h2>{list.name}</h2>
                <span className="item-count">{list.items.length} items</span>
              </div>
              <div className="rank-list-preview">
                {list.items.slice(0, 3).map((item, index) => (
                  <div key={item.id} className="preview-item">
                    <span className="preview-rank">#{index + 1}</span>
                    <span className="preview-name">{item.name}</span>
                    <span className="preview-score">{item.score.toFixed(2)}</span>
                  </div>
                ))}
                {list.items.length > 3 && (
                  <div className="preview-more">
                    +{list.items.length - 3} more...
                  </div>
                )}
              </div>
              <button className="view-button">View Full Rankings →</button>
            </div>
          ))}
        </div>
      )}

      {selectedList && (
        <div className="rank-detail-view">
          <button 
            className="back-button"
            onClick={() => setSelectedRankList(null)}
          >
            ← Back to All Rankings
          </button>
          
          <div className="rank-detail-header">
            <h2>{selectedList.name}</h2>
            <p className="rank-detail-subtitle">
              {selectedList.items.length} items • Sorted by score (highest to lowest)
            </p>
          </div>

          <div className="rank-items-list">
            {selectedList.items.map((item, index) => {
              const maxScore = selectedList.items[0].score
              const percentage = maxScore > 0 ? (item.score / maxScore) * 100 : 0
              const createdDate = new Date(item.createdAt)
              const formattedDate = createdDate.toLocaleDateString('en-US', {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
              })
              
              return (
                <div key={item.id} className="rank-item">
                  <div className="rank-position">
                    <span className="position-number">#{index + 1}</span>
                  </div>
                  <div className="rank-item-content">
                    <div className="rank-item-header">
                      <div className="rank-item-info">
                        <span className="rank-item-name">{item.name}</span>
                        <span className="rank-item-timestamp">{formattedDate}</span>
                      </div>
                      <span className="rank-item-score">{item.score.toFixed(2)}</span>
                    </div>
                    <div className="rank-item-bar-container">
                      <div 
                        className="rank-item-bar"
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                  </div>
                </div>
              )
            })}
          </div>

          <div className="rank-stats">
            <div className="stat-card">
              <div className="stat-label">Highest Score</div>
              <div className="stat-value">
                {selectedList.items[0]?.score.toFixed(2) || 'N/A'}
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Average Score</div>
              <div className="stat-value">
                {(selectedList.items.reduce((sum, item) => sum + item.score, 0) / selectedList.items.length).toFixed(2)}
              </div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Lowest Score</div>
              <div className="stat-value">
                {selectedList.items[selectedList.items.length - 1]?.score.toFixed(2) || 'N/A'}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

