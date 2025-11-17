import { useState, useCallback } from 'react'
import { Graph, IdUtils } from '@graphprotocol/grc-20'
import type { Id } from '@graphprotocol/grc-20'
import { EditProposal } from '@graphprotocol/grc-20/proto'
import type { PropertyGraph } from './types'

// Standard property UUIDs that will be created with consistent IDs across all rank lists
// These properties are created with hardcoded UUIDs so they can be easily identified in the database
// NOTE: Item entities will be created with their UUIDs from categoryData.ts
export const ASSUMED_PROPERTY_UUIDS = {
  NAME: 'a126ca53-0c8e-48d5-b888-82c734c38935',        // "name" property (STRING)
  RANK_TYPE: 'bafdbdc9-2576-40e7-beca-06bdbf99a198',  // "rank_type" property (STRING)
  RANKS: 'b51f6fc8-556a-40d0-ba87-616a92a626ef',      // "ranks" relation type (RELATION)
  SCORE: '665d731a-ee6f-469d-81d2-11da727ca2cf',      // "score" property (NUMBER)
} as const

// GRC-20 data types
type DataType = 'STRING' | 'NUMBER' | 'BOOLEAN' | 'TIME' | 'POINT' | 'RELATION'

// GRC-20 Edit structure (collection of operations)
export interface GRC20Edit {
  name: string
  ops: any[]
}

export interface PreparedGRC20Data {
  edit: GRC20Edit
  summary: {
    totalOps: number
    entityOps: number
    propertyOps: number
    relationOps: number
  }
}

export function useGRC20() {
  const [isPreparing, setIsPreparing] = useState(false)
  const [preparedData, setPreparedData] = useState<PreparedGRC20Data | null>(null)
  const [prepareStatus, setprepareStatus] = useState<{
    status: 'idle' | 'success' | 'error'
    message?: string
  }>({ status: 'idle' })
  const [isSending, setIsSending] = useState(false)
  const [sendStatus, setSendStatus] = useState<{
    status: 'idle' | 'success' | 'error'
    message?: string
  }>({ status: 'idle' })

  // Helper to determine GRC-20 data type
  const getDataType = (value: any): DataType => {
    if (typeof value === 'number') return 'NUMBER'
    if (typeof value === 'boolean') return 'BOOLEAN'
    if (typeof value === 'string') {
      // Check if it's an ISO date
      if (/^\d{4}-\d{2}-\d{2}T/.test(value)) return 'TIME'
      return 'STRING'
    }
    return 'STRING'
  }

  // Convert property graph to GRC-20 edits
  const prepareGRC20Edits = useCallback(
    async (graph: PropertyGraph, metadata?: { title?: string; description?: string }) => {
      setIsPreparing(true)
      setprepareStatus({ status: 'idle' })

      try {
        const allOps: any[] = []
        const createdProperties = new Map<string, Id>()
        const entityIdMap = new Map<string, Id>() // Map our IDs to GRC-20 IDs

        let entityOpCount = 0
        let propertyOpCount = 0
        let relationOpCount = 0

        // Tier metadata for description labels
        const tierMetadata = [
          { label: 'S', score: 6 },
          { label: 'A', score: 5 },
          { label: 'B', score: 4 },
          { label: 'C', score: 3 },
          { label: 'D', score: 2 },
          { label: 'F', score: 1 },
        ]

        // Helper to get or create a property
        const getOrCreateProperty = (name: string, dataType: DataType): Id => {
          const key = `${name}:${dataType}`
          if (!createdProperties.has(key)) {
            const result = Graph.createProperty({ 
              name, 
              dataType,
            })
            createdProperties.set(key, result.id)
            // Add ops with description
            result.ops.forEach(op => {
              allOps.push({
                ...op,
                _description: `Create property "${name}" with type ${dataType}`,
              })
            })
            propertyOpCount += result.ops.length
          }
          return createdProperties.get(key)!
        }

        // Helper to convert UUID string to bytes
        const uuidToBytes = (uuid: string): Uint8Array => {
          const hex = uuid.replace(/-/g, '')
          if (hex.length !== 32) {
            throw new Error(`Invalid UUID format: ${uuid} (hex length: ${hex.length})`)
          }
          const bytes = new Uint8Array(16)
          for (let i = 0; i < 16; i++) {
            bytes[i] = parseInt(hex.substring(i * 2, i * 2 + 2), 16)
          }
          return bytes
        }

        // Create common properties with hardcoded UUIDs for consistency
        console.log(`🏗️  Creating standard properties with assumed UUIDs:`)
        
        const namePropertyId = IdUtils.fromBytes(uuidToBytes(ASSUMED_PROPERTY_UUIDS.NAME))
        const namePropertyResult = Graph.createProperty({
          id: namePropertyId,
          name: 'name',
          dataType: 'STRING',
        })
        namePropertyResult.ops.forEach(op => {
          allOps.push({
            ...op,
            _description: `Create property "name" (STRING) with UUID ${ASSUMED_PROPERTY_UUIDS.NAME}`,
          })
        })
        propertyOpCount += namePropertyResult.ops.length
        console.log(`   ✓ "name" (STRING): ${namePropertyId} (${ASSUMED_PROPERTY_UUIDS.NAME})`)
        
        const rankTypePropertyId = IdUtils.fromBytes(uuidToBytes(ASSUMED_PROPERTY_UUIDS.RANK_TYPE))
        const rankTypePropertyResult = Graph.createProperty({
          id: rankTypePropertyId,
          name: 'rank_type',
          dataType: 'STRING',
        })
        rankTypePropertyResult.ops.forEach(op => {
          allOps.push({
            ...op,
            _description: `Create property "rank_type" (STRING) with UUID ${ASSUMED_PROPERTY_UUIDS.RANK_TYPE}`,
          })
        })
        propertyOpCount += rankTypePropertyResult.ops.length
        console.log(`   ✓ "rank_type" (STRING): ${rankTypePropertyId} (${ASSUMED_PROPERTY_UUIDS.RANK_TYPE})`)
        
        const ranksPropertyId = IdUtils.fromBytes(uuidToBytes(ASSUMED_PROPERTY_UUIDS.RANKS))
        const ranksPropertyResult = Graph.createProperty({
          id: ranksPropertyId,
          name: 'ranks',
          dataType: 'RELATION',
        })
        ranksPropertyResult.ops.forEach(op => {
          allOps.push({
            ...op,
            _description: `Create property "ranks" (RELATION) with UUID ${ASSUMED_PROPERTY_UUIDS.RANKS}`,
          })
        })
        propertyOpCount += ranksPropertyResult.ops.length
        console.log(`   ✓ "ranks" (RELATION): ${ranksPropertyId} (${ASSUMED_PROPERTY_UUIDS.RANKS})`)
        
        const scorePropertyId = IdUtils.fromBytes(uuidToBytes(ASSUMED_PROPERTY_UUIDS.SCORE))
        const scorePropertyResult = Graph.createProperty({
          id: scorePropertyId,
          name: 'score',
          dataType: 'NUMBER',
        })
        scorePropertyResult.ops.forEach(op => {
          allOps.push({
            ...op,
            _description: `Create property "score" (NUMBER) with UUID ${ASSUMED_PROPERTY_UUIDS.SCORE}`,
          })
        })
        propertyOpCount += scorePropertyResult.ops.length
        console.log(`   ✓ "score" (NUMBER): ${scorePropertyId} (${ASSUMED_PROPERTY_UUIDS.SCORE})`)
        
        // Store properties in the map
        createdProperties.set('name:STRING', namePropertyId)
        createdProperties.set('rank_type:STRING', rankTypePropertyId)
        createdProperties.set('score:NUMBER', scorePropertyId)

        // Process entities - create ALL entities (items + RankList)
        console.log('🔄 Processing entities...')
        
        // First, create item entities
        const itemEntities = graph.entities.filter(e => !('rank_type' in e.properties && e.properties.rank_type === 'weighted_rank'))
        console.log(`📦 Creating ${itemEntities.length} item entities:`)
        for (const itemEntity of itemEntities) {
          // Use the hardcoded UUID from categoryData.ts
          console.log(`   Processing entity: ${itemEntity.id} (${itemEntity.properties.name})`)

          const itemGrc20Id = IdUtils.fromBytes(uuidToBytes(itemEntity.id))
          entityIdMap.set(itemEntity.id, itemGrc20Id)
          
          // Prepare values for the item entity
          const values: Array<{ property: Id; value: string }> = []
          
          for (const [attrName, attrValue] of Object.entries(itemEntity.properties)) {
            const dataType = getDataType(attrValue)
            const propertyId = getOrCreateProperty(attrName, dataType)
            
            values.push({
              property: propertyId,
              value: String(attrValue),
            })
          }
          
          // Create item entity
          const entityResult = Graph.createEntity({
            id: itemGrc20Id,
            values,
          })
          
          // Add ops with description
          entityResult.ops.forEach(op => {
            allOps.push({
              ...op,
              _description: `Create item entity "${itemEntity.properties.name}"`,
            })
          })
          entityOpCount += entityResult.ops.length
          
          console.log(`   ✅ Created item: "${itemEntity.properties.name}" (${itemGrc20Id})`)
        }
        
        // Now create the RankList entity
        const rankListEntity = graph.entities.find(e => 'rank_type' in e.properties && e.properties.rank_type === 'weighted_rank')
        if (rankListEntity) {
          // Generate a GRC-20 ID for the rank list
          const rankListGrc20Id = IdUtils.generate()
          entityIdMap.set(rankListEntity.id, rankListGrc20Id)

          // Prepare values for the rank list entity
          const values: Array<{ property: Id; value: string }> = []
          
          for (const [attrName, attrValue] of Object.entries(rankListEntity.properties)) {
            const dataType = getDataType(attrValue)
            const propertyId = getOrCreateProperty(attrName, dataType)
            
            values.push({
              property: propertyId,
              value: String(attrValue),
            })
          }

          // Create rank list entity
          const entityResult = Graph.createEntity({
            id: rankListGrc20Id,
            values,
          })
          
          // Add ops with description
          entityResult.ops.forEach(op => {
            allOps.push({
              ...op,
              _description: `Create RankList entity "${rankListEntity.properties.name}"`,
            })
          })
          entityOpCount += entityResult.ops.length
          
          console.log(`✅ Created RankList entity: ${rankListEntity.properties.name}`)
        }

        // Process relations
        console.log('🔄 Creating relations to existing item entities...')
        for (const relation of graph.relations) {
          // Generate a GRC-20 ID for this relation
          const grc20RelationId = IdUtils.generate()
          
          // Get the mapped GRC-20 IDs for from/to entities
          const fromGrc20Id = entityIdMap.get(relation.from)
          const toGrc20Id = entityIdMap.get(relation.to)

          if (!fromGrc20Id || !toGrc20Id) {
            console.warn(`Skipping relation ${relation.id}: entity not found in mapping`)
            continue
          }

          // Create relation with score as entityValue
          const entityValues = relation.properties.score !== undefined 
            ? [{ 
                property: scorePropertyId, 
                value: String(relation.properties.score) 
              }]
            : undefined

          const relationResult = Graph.createRelation({
            id: grc20RelationId, // Use GRC-20 generated ID
            fromEntity: fromGrc20Id, // Use mapped GRC-20 ID
            toEntity: toGrc20Id, // Use mapped GRC-20 ID
            type: ranksPropertyId,
            entityValues,
          })
          
          // Add ops with description
          const itemEntity = graph.entities.find(e => e.id === relation.to)
          const itemName = itemEntity?.properties.name || 'Unknown'
          const score = relation.properties.score
          const tierLabel = tierMetadata.find(t => t.score === score)?.label || score
          
          relationResult.ops.forEach(op => {
            allOps.push({
              ...op,
              _description: `Rank "${itemName}" as tier ${tierLabel} (score: ${score})`,
            })
          })
          relationOpCount += relationResult.ops.length
        }

        // Create the edit
        const edit: GRC20Edit = {
          name: metadata?.title || 'Rank List',
          ops: allOps,
        }

        const result: PreparedGRC20Data = {
          edit,
          summary: {
            totalOps: allOps.length,
            entityOps: entityOpCount,
            propertyOps: propertyOpCount,
            relationOps: relationOpCount,
          },
        }

        setPreparedData(result)
        setprepareStatus({
          status: 'success',
          message: `Successfully prepared ${allOps.length} GRC-20 operations`,
        })

        console.log('✅ GRC-20 Edit prepared:', edit)
        console.log('📊 Summary:', result.summary)

        return result
      } catch (error: any) {
        console.error('Failed to prepare GRC-20 edits:', error)
        setprepareStatus({
          status: 'error',
          message: error.message || 'Failed to prepare GRC-20 edits',
        })
        throw error
      } finally {
        setIsPreparing(false)
      }
    },
    []
  )

  const resetPreparedData = useCallback(() => {
    setPreparedData(null)
    setprepareStatus({ status: 'idle' })
  }, [])

  const encodeGRC20Edits = useCallback((authorAddress: `0x${string}`) => {
    if (!preparedData) {
      throw new Error('No prepared data to encode. Call prepareGRC20Edits first.')
    }
    
    try {
      // Encode the edit to binary format (Uint8Array)
      const editBytes = EditProposal.encode({
        name: preparedData.edit.name,
        ops: preparedData.edit.ops,
        author: authorAddress
      })

      // Convert to base64 string
      const base64String = btoa(String.fromCharCode(...editBytes))

      console.log('✅ Encoded GRC-20 edits to base64:', base64String)

      return base64String
    } catch (error: any) {
      console.error('Failed to encode GRC-20 edits:', error)
      throw error
    }
  }, [preparedData])

  const sendToBackend = useCallback(async (base64Data: string, authorAddress: `0x${string}`) => {
    setIsSending(true)
    setSendStatus({ status: 'idle' })

    try {
      const response = await fetch('http://localhost:8080/cache', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          data: base64Data,
        })
      })

      if (!response.ok) {
        const errorText = await response.text()
        throw new Error(`HTTP error! status: ${response.status}, message: ${errorText}`)
      }

      const result = await response.json()

      console.log('✅ Successfully saved rank to backend:', result)
      setSendStatus({
        status: 'success',
        message: result.message || 'Rank saved successfully!'
      })

      return result
    } catch (error: any) {
      console.error('Failed to save rank:', error)
      setSendStatus({
        status: 'error',
        message: error.message || 'Failed to save rank'
      })
      throw error
    } finally {
      setIsSending(false)
    }
  }, [])

  // Combined function to save rank in one step
  const saveRank = useCallback(async (
    graph: PropertyGraph, 
    authorAddress: `0x${string}`,
    metadata?: { title?: string; description?: string }
  ) => {
    setIsPreparing(true)
    setIsSending(true)
    setprepareStatus({ status: 'idle' })
    setSendStatus({ status: 'idle' })

    try {
      // Step 1: Prepare GRC-20 edits (inline without using state)
      console.log('📝 Preparing GRC-20 edits...')
      const allOps: any[] = []
      const createdProperties = new Map<string, Id>()
      const entityIdMap = new Map<string, Id>()

      let entityOpCount = 0
      let propertyOpCount = 0
      let relationOpCount = 0

      // Helper to get or create a property
      const getOrCreateProperty = (name: string, dataType: DataType): Id => {
        const key = `${name}:${dataType}`
        if (!createdProperties.has(key)) {
          const result = Graph.createProperty({ 
            name, 
            dataType,
          })
          createdProperties.set(key, result.id)
          result.ops.forEach(op => {
            allOps.push({
              ...op,
              _description: `Create property "${name}" with type ${dataType}`,
            })
          })
          propertyOpCount += result.ops.length
        }
        return createdProperties.get(key)!
      }

      // Helper to convert UUID string to bytes
      const uuidToBytes = (uuid: string): Uint8Array => {
        const hex = uuid.replace(/-/g, '')
        if (hex.length !== 32) {
          throw new Error(`Invalid UUID format: ${uuid} (hex length: ${hex.length})`)
        }
        const bytes = new Uint8Array(16)
        for (let i = 0; i < 16; i++) {
          bytes[i] = parseInt(hex.substring(i * 2, i * 2 + 2), 16)
        }
        return bytes
      }

      // Create common properties with hardcoded UUIDs for consistency
      console.log(`🏗️  Creating standard properties with assumed UUIDs:`)
      
      const namePropertyId = IdUtils.fromBytes(uuidToBytes(ASSUMED_PROPERTY_UUIDS.NAME))
      const namePropertyResult = Graph.createProperty({
        id: namePropertyId,
        name: 'name',
        dataType: 'STRING',
      })
      namePropertyResult.ops.forEach(op => {
        allOps.push({
          ...op,
          _description: `Create property "name" (STRING) with UUID ${ASSUMED_PROPERTY_UUIDS.NAME}`,
        })
      })
      propertyOpCount += namePropertyResult.ops.length
      
      const rankTypePropertyId = IdUtils.fromBytes(uuidToBytes(ASSUMED_PROPERTY_UUIDS.RANK_TYPE))
      const rankTypePropertyResult = Graph.createProperty({
        id: rankTypePropertyId,
        name: 'rank_type',
        dataType: 'STRING',
      })
      rankTypePropertyResult.ops.forEach(op => {
        allOps.push({
          ...op,
          _description: `Create property "rank_type" (STRING) with UUID ${ASSUMED_PROPERTY_UUIDS.RANK_TYPE}`,
        })
      })
      propertyOpCount += rankTypePropertyResult.ops.length
      
      const ranksPropertyId = IdUtils.fromBytes(uuidToBytes(ASSUMED_PROPERTY_UUIDS.RANKS))
      const ranksPropertyResult = Graph.createProperty({
        id: ranksPropertyId,
        name: 'ranks',
        dataType: 'RELATION',
      })
      ranksPropertyResult.ops.forEach(op => {
        allOps.push({
          ...op,
          _description: `Create property "ranks" (RELATION) with UUID ${ASSUMED_PROPERTY_UUIDS.RANKS}`,
        })
      })
      propertyOpCount += ranksPropertyResult.ops.length
      
      const scorePropertyId = IdUtils.fromBytes(uuidToBytes(ASSUMED_PROPERTY_UUIDS.SCORE))
      const scorePropertyResult = Graph.createProperty({
        id: scorePropertyId,
        name: 'score',
        dataType: 'NUMBER',
      })
      scorePropertyResult.ops.forEach(op => {
        allOps.push({
          ...op,
          _description: `Create property "score" (NUMBER) with UUID ${ASSUMED_PROPERTY_UUIDS.SCORE}`,
        })
      })
      propertyOpCount += scorePropertyResult.ops.length
      
      // Store properties in the map
      createdProperties.set('name:STRING', namePropertyId)
      createdProperties.set('rank_type:STRING', rankTypePropertyId)
      createdProperties.set('score:NUMBER', scorePropertyId)

      // Process entities - create ALL entities (items + RankList)
      console.log('🔄 Processing entities...')
      
      // First, create item entities
      const itemEntities = graph.entities.filter(e => !('rank_type' in e.properties && e.properties.rank_type === 'weighted_rank'))
      console.log(`📦 Creating ${itemEntities.length} item entities:`)
      for (const itemEntity of itemEntities) {
        const itemGrc20Id = IdUtils.fromBytes(uuidToBytes(itemEntity.id))
        entityIdMap.set(itemEntity.id, itemGrc20Id)
        
        const values: Array<{ property: Id; value: string }> = []
        
        for (const [attrName, attrValue] of Object.entries(itemEntity.properties)) {
          const dataType = getDataType(attrValue)
          const propertyId = getOrCreateProperty(attrName, dataType)
          
          values.push({
            property: propertyId,
            value: String(attrValue),
          })
        }
        
        const entityResult = Graph.createEntity({
          id: itemGrc20Id,
          values,
        })
        
        entityResult.ops.forEach(op => {
          allOps.push({
            ...op,
            _description: `Create item entity "${itemEntity.properties.name}" with ${values.length} properties`,
          })
        })
        entityOpCount += entityResult.ops.length
      }

      // Then, create the RankList entity
      const rankListEntities = graph.entities.filter(e => 'rank_type' in e.properties && e.properties.rank_type === 'weighted_rank')
      console.log(`📋 Creating ${rankListEntities.length} rank list entity:`)
      
      if (rankListEntities.length > 0) {
        const rankListEntity = rankListEntities[0]
        const rankListGrc20Id = IdUtils.fromBytes(uuidToBytes(rankListEntity.id))
        entityIdMap.set(rankListEntity.id, rankListGrc20Id)
        
        const values: Array<{ property: Id; value: string }> = []
        
        for (const [attrName, attrValue] of Object.entries(rankListEntity.properties)) {
          const dataType = getDataType(attrValue)
          const propertyId = getOrCreateProperty(attrName, dataType)
          
          values.push({
            property: propertyId,
            value: String(attrValue),
          })
        }
        
        const entityResult = Graph.createEntity({
          id: rankListGrc20Id,
          values,
        })
        
        entityResult.ops.forEach(op => {
          allOps.push({
            ...op,
            _description: `Create RankList entity "${rankListEntity.properties.name}"`,
          })
        })
        entityOpCount += entityResult.ops.length
      }

      // Create relations
      console.log(`🔗 Creating ${graph.relations.length} relations:`)
      for (const relation of graph.relations) {
        const fromGrc20Id = entityIdMap.get(relation.from)
        const toGrc20Id = entityIdMap.get(relation.to)
        
        if (!fromGrc20Id || !toGrc20Id) {
          console.warn(`⚠️  Skipping relation - missing entity mapping`)
          continue
        }

        const entityValues = relation.properties.score !== undefined 
          ? [{ 
              property: scorePropertyId, 
              value: String(relation.properties.score) 
            }]
          : undefined

        const relationResult = Graph.createRelation({
          id: IdUtils.generate(),
          fromEntity: fromGrc20Id,
          toEntity: toGrc20Id,
          type: ranksPropertyId,
          entityValues,
        })

        relationResult.ops.forEach(op => {
          allOps.push({
            ...op,
            _description: `Create relation with score ${relation.properties.score}`,
          })
        })
        relationOpCount += relationResult.ops.length
      }

      const editName = metadata?.title || 'Rank List Edit'
      const edit: GRC20Edit = {
        name: editName,
        ops: allOps,
      }

      console.log('✅ GRC-20 edits prepared successfully!')
      console.log(`   - Total operations: ${allOps.length}`)
      console.log(`   - Entity operations: ${entityOpCount}`)
      console.log(`   - Property operations: ${propertyOpCount}`)
      console.log(`   - Relation operations: ${relationOpCount}`)

      setprepareStatus({ status: 'success', message: 'Edits prepared successfully' })

      // Step 2: Encode the prepared data
      console.log('🔐 Encoding GRC-20 edits...')
      const editBytes = EditProposal.encode({
        name: edit.name,
        ops: edit.ops,
        author: authorAddress
      })
      const base64Data = btoa(String.fromCharCode(...editBytes))
      
      // Step 3: Send to backend
      console.log('📤 Sending to backend...')
      
      // Try REST API endpoint since GraphQL mutations aren't configured
      const response = await fetch('http://localhost:8080/cache', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          data: base64Data,
        })
      })

      if (!response.ok) {
        const errorText = await response.text()
        throw new Error(`HTTP error! status: ${response.status}, message: ${errorText}`)
      }

      const result = await response.json()

      console.log('✅ Rank saved successfully!', result)
      setSendStatus({
        status: 'success',
        message: result.message || 'Rank saved successfully!'
      })

      return result
    } catch (error: any) {
      console.error('❌ Failed to save rank:', error)
      setprepareStatus({
        status: 'error',
        message: error.message || 'Failed to save rank'
      })
      setSendStatus({
        status: 'error',
        message: error.message || 'Failed to save rank'
      })
      throw error
    } finally {
      setIsPreparing(false)
      setIsSending(false)
    }
  }, [])

  return {
    isPreparing,
    preparedData,
    prepareStatus,
    prepareGRC20Edits,
    resetPreparedData,
    encodeGRC20Edits,
    isSending,
    sendStatus,
    sendToBackend,
    saveRank,
  }
}

